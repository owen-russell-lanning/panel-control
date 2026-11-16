use crate::backend::{
    AudioApplication, CpuInfo, DiskInfo, FullscreenApp, GpuInfo, MemoryInfo,
    MonitoringHelperStatus, MusicTrack, OsBackend, SteamGame, SteamGameInstall,
};
use regex::Regex;
use reqwest::blocking::Client;
use std::{
    collections::HashMap,
    env, fs,
    os::unix::fs::MetadataExt,
    path::{Path, PathBuf},
    sync::Mutex,
};

mod audio;
mod cpu;
mod disks;
mod gpu;
mod steam;
mod util;

use self::{
    audio::*, cpu::*, disks::*, gpu::lspci_entries, gpu::subsystem_model, steam::*, util::*,
};

const MANGOHUD_COMMAND: &str = "MANGOHUD_CONFIG=alpha=0,background_alpha=0,read_cfg,autostart_log=1,log_interval=500,output_folder=$HOME/.local/share/panel-control/mangohud mangohud %command%";
const PANEL_CONTROL_OUTPUT_FOLDER: &str = "output_folder=$HOME/.local/share/panel-control/mangohud";

fn find_steam_user_config_path(
    steam_paths: &[PathBuf],
    steam_user_id: Option<&str>,
) -> Result<PathBuf, String> {
    let mut candidates = Vec::new();
    for steam_path in steam_paths {
        let user_data = steam_path.join("userdata");
        let entries = match fs::read_dir(user_data) {
            Ok(entries) => entries,
            Err(_) => continue,
        };
        for entry in entries.flatten() {
            if !entry.file_type().map(|kind| kind.is_dir()).unwrap_or(false)
                || !entry
                    .file_name()
                    .to_string_lossy()
                    .bytes()
                    .all(|byte| byte.is_ascii_digit())
                || steam_user_id
                    .is_some_and(|user_id| entry.file_name().to_string_lossy() != user_id)
            {
                continue;
            }
            let config = entry.path().join("config/localconfig.vdf");
            if let Ok(metadata) = fs::metadata(&config) {
                if let Ok(modified) = metadata.modified() {
                    candidates.push((modified, config));
                }
            }
        }
    }
    candidates.sort_by(|left, right| right.0.cmp(&left.0));
    candidates
        .into_iter()
        .next()
        .map(|(_, path)| path)
        .ok_or_else(|| "Could not find a Steam user localconfig.vdf file".into())
}

/// Cached Steam user info read from loginusers.vdf or the Steam Web API.
#[derive(Clone, Debug, Default, serde::Serialize, serde::Deserialize)]
pub(super) struct SteamUserInfo {
    pub name: String,
    pub avatar: Option<String>,
}

pub struct ArchBackend {
    previous_cpu_times: Mutex<HashMap<String, CpuTimes>>,
    steam_names_cache: Mutex<HashMap<String, SteamUserInfo>>,
}

impl ArchBackend {
    pub fn new() -> Self {
        let cache_path = steam_user_cache_path();
        let steam_names_cache = load_steam_names_cache(&cache_path);
        Self {
            previous_cpu_times: Mutex::new(read_cpu_times().unwrap_or_default()),
            steam_names_cache: Mutex::new(steam_names_cache),
        }
    }

    fn get_steam_user_config_path(&self, steam_user_id: Option<&str>) -> Result<PathBuf, String> {
        let home = env::var_os("HOME").map(PathBuf::from).unwrap_or_default();
        let mut steam_paths = Vec::new();
        if let Some(path) = env::var_os("STEAM_DIR") {
            steam_paths.push(PathBuf::from(path));
        }
        steam_paths.extend([
            home.join(".steam/steam"),
            home.join(".steam/root"),
            home.join(".local/share/Steam"),
            home.join(".var/app/com.valvesoftware.Steam/.local/share/Steam"),
        ]);
        find_steam_user_config_path(&steam_paths, steam_user_id)
    }

    fn read_games_with_monitoring_installed(
        &self,
        games: Vec<SteamGame>,
    ) -> Result<Vec<SteamGame>, String> {
        Ok(games
            .into_iter()
            .filter(|game| {
                let config_path =
                    match self.get_steam_user_config_path(game.steam_user_id.as_deref()) {
                        Ok(path) => path,
                        Err(_) => return false,
                    };
                let contents = match fs::read_to_string(config_path) {
                    Ok(contents) => contents,
                    Err(_) => return false,
                };
                let root = match parse_vdf(&contents) {
                    Ok(root) => root,
                    Err(_) => return false,
                };
                find_vdf_node(
                    &root,
                    &[
                        "UserLocalConfigStore",
                        "Software",
                        "Valve",
                        "Steam",
                        "apps",
                        &game.app_id,
                    ],
                )
                .and_then(|node| {
                    node.children
                        .iter()
                        .find(|child| child.key.eq_ignore_ascii_case("LaunchOptions"))
                })
                .and_then(|node| node.value.as_deref())
                .map(is_panel_control_managed_command)
                .unwrap_or(false)
            })
            .collect())
    }

    fn update_game_monitoring(
        &self,
        game: SteamGame,
        enabled: bool,
    ) -> Result<Option<String>, String> {
        ensure_steam_is_not_running()?;
        let config_path = self.get_steam_user_config_path(game.steam_user_id.as_deref())?;
        let contents = fs::read_to_string(&config_path)
            .map_err(|error| format!("Unable to read {}: {error}", config_path.display()))?;
        let mut root = parse_vdf(&contents)?;
        let app_path = [
            "UserLocalConfigStore",
            "Software",
            "Valve",
            "Steam",
            "apps",
            &game.app_id,
        ];
        let app_node = find_vdf_node(&root, &app_path);
        let options_node = app_node.and_then(|node| {
            node.children
                .iter()
                .find(|child| child.key.eq_ignore_ascii_case("LaunchOptions"))
        });
        let current_options = options_node
            .and_then(|node| node.value.clone())
            .unwrap_or_default();
        let managed = current_options.starts_with(MANGOHUD_COMMAND)
            || is_panel_control_managed_command(&current_options);
        let trailing_options = strip_mangohud_prefix(&current_options);
        let original_options = if managed {
            trailing_options.clone()
        } else {
            current_options.clone()
        };
        let updated_options = if enabled {
            if current_options.starts_with(MANGOHUD_COMMAND) {
                current_options.clone()
            } else {
                let mut trailing = strip_mangohud_prefix(&current_options);
                trailing = trailing
                    .strip_prefix("%command%")
                    .unwrap_or(&trailing)
                    .trim_start()
                    .to_string();
                if trailing.is_empty() {
                    MANGOHUD_COMMAND.to_string()
                } else {
                    format!("{MANGOHUD_COMMAND} {trailing}")
                }
            }
        } else {
            strip_mangohud_prefix(&current_options)
        };

        if enabled {
            let log_path = env::var_os("HOME")
                .map(PathBuf::from)
                .unwrap_or_default()
                .join(".local/share/panel-control/mangohud");
            fs::create_dir_all(log_path)
                .map_err(|error| format!("Unable to create MangoHud output folder: {error}"))?;
        }

        let app_node = find_vdf_node_mut(&mut root, &app_path);
        let options_node = app_node.and_then(|node| {
            node.children
                .iter_mut()
                .find(|child| child.key.eq_ignore_ascii_case("LaunchOptions"))
        });
        let updated_contents = if let Some(node) = options_node {
            let start = node
                .value_start
                .ok_or_else(|| "Steam LaunchOptions has no value".to_string())?;
            let end = node
                .value_end
                .ok_or_else(|| "Steam LaunchOptions has no end position".to_string())?;
            format!(
                "{}{}{}",
                &contents[..start],
                escape_vdf_string(&updated_options),
                &contents[end..]
            )
        } else {
            insert_launch_options(
                &contents,
                &root,
                &game.app_id,
                &updated_options,
                &config_path,
            )?
        };

        let temporary_path = config_path.with_extension(format!("vdf.{}.tmp", std::process::id()));
        fs::write(&temporary_path, updated_contents)
            .map_err(|error| format!("Unable to write {}: {error}", temporary_path.display()))?;
        fs::rename(&temporary_path, &config_path)
            .map_err(|error| format!("Unable to update {}: {error}", config_path.display()))?;
        Ok(Some(original_options))
    }

    fn read_cpu_temperature_c(&self) -> Option<f64> {
        let mut temperatures = Vec::new();
        if let Ok(sensors) = fs::read_dir("/sys/class/hwmon") {
            for sensor in sensors.flatten() {
                let sensor_path = sensor.path();
                let name = read_text(sensor_path.join("name")).unwrap_or_default();
                if !["coretemp", "k10temp", "zenpower", "cpu"]
                    .iter()
                    .any(|prefix| name.to_lowercase().starts_with(prefix))
                {
                    continue;
                }
                collect_sensor_temperatures(&sensor_path, &mut temperatures);
            }
        }
        if let Ok(zones) = fs::read_dir("/sys/class/thermal") {
            for zone in zones.flatten() {
                if !zone
                    .file_name()
                    .to_string_lossy()
                    .starts_with("thermal_zone")
                {
                    continue;
                }
                let zone_path = zone.path();
                let zone_type = read_text(zone_path.join("type")).unwrap_or_default();
                if zone_type.to_lowercase().contains("cpu")
                    || zone_type.to_lowercase().contains("package")
                {
                    if let Some(value) = read_temperature(zone_path.join("temp")) {
                        temperatures.push(value);
                    }
                }
            }
        }
        temperatures
            .into_iter()
            .reduce(f64::max)
            .map(|value| (value * 10.0).round() / 10.0)
    }

    fn read_gpu_temperature_c(&self) -> Option<f64> {
        let mut temperatures = Vec::new();
        if let Ok(cards) = fs::read_dir("/sys/class/drm") {
            for card in cards.flatten() {
                if !card.file_name().to_string_lossy().starts_with("card")
                    || card.file_name().to_string_lossy().contains('-')
                {
                    continue;
                }
                let hwmon = card.path().join("device/hwmon");
                if let Ok(sensors) = fs::read_dir(hwmon) {
                    for sensor in sensors.flatten() {
                        collect_sensor_temperatures(&sensor.path(), &mut temperatures);
                    }
                }
            }
        }
        if let Ok(sensors) = fs::read_dir("/sys/class/hwmon") {
            for sensor in sensors.flatten() {
                let sensor_path = sensor.path();
                let name = read_text(sensor_path.join("name")).unwrap_or_default();
                if ["amdgpu", "nouveau", "nvidia", "i915", "xe", "radeon", "gpu"]
                    .iter()
                    .any(|prefix| name.to_lowercase().starts_with(prefix))
                {
                    collect_sensor_temperatures(&sensor_path, &mut temperatures);
                }
            }
        }
        if let Ok(zones) = fs::read_dir("/sys/class/thermal") {
            for zone in zones.flatten() {
                if !zone
                    .file_name()
                    .to_string_lossy()
                    .starts_with("thermal_zone")
                {
                    continue;
                }
                let zone_path = zone.path();
                if read_text(zone_path.join("type"))
                    .unwrap_or_default()
                    .to_lowercase()
                    .contains("gpu")
                {
                    if let Some(value) = read_temperature(zone_path.join("temp")) {
                        temperatures.push(value);
                    }
                }
            }
        }
        temperatures
            .into_iter()
            .reduce(f64::max)
            .map(|value| (value * 10.0).round() / 10.0)
    }
}

impl OsBackend for ArchBackend {
    fn get_cpu_info(&self) -> Result<CpuInfo, String> {
        let current = read_cpu_times()?;
        let mut previous = self
            .previous_cpu_times
            .lock()
            .map_err(|_| "CPU state lock is poisoned".to_string())?;
        let usage = cpu_usage(previous.get("cpu"), current.get("cpu"));
        let mut core_times: Vec<_> = current
            .iter()
            .filter(|(name, _)| {
                name.strip_prefix("cpu")
                    .map(|suffix| !suffix.is_empty() && suffix.bytes().all(|b| b.is_ascii_digit()))
                    .unwrap_or(false)
            })
            .collect();
        core_times.sort_by_key(|(name, _)| {
            name.strip_prefix("cpu")
                .and_then(|suffix| suffix.parse::<usize>().ok())
                .unwrap_or(usize::MAX)
        });
        let core_usage = core_times
            .into_iter()
            .map(|(name, times)| cpu_usage(previous.get(name), Some(times)))
            .collect();
        *previous = current;

        let cpuinfo = fs::read_to_string("/proc/cpuinfo")
            .map_err(|error| format!("Unable to read /proc/cpuinfo: {error}"))?;
        let speed_regex = Regex::new(r"(?m)^cpu MHz\s*:\s*([\d.]+)").unwrap();
        let speeds: Vec<f64> = speed_regex
            .captures_iter(&cpuinfo)
            .filter_map(|capture| capture.get(1)?.as_str().parse().ok())
            .collect();
        let speed_mhz = if speeds.is_empty() {
            0.0
        } else {
            speeds.iter().sum::<f64>() / speeds.len() as f64
        };
        let cpu_temperature_c = self.read_cpu_temperature_c();
        Ok(CpuInfo {
            usage,
            speed_mhz,
            core_usage,
            cpu_temperature_c,
        })
    }

    fn get_hostname(&self) -> Result<Option<String>, String> {
        Ok(read_text("/proc/sys/kernel/hostname"))
    }

    fn get_gpu_temperature_c(&self) -> Result<Option<f64>, String> {
        Ok(self.read_gpu_temperature_c())
    }

    fn get_gpus(&self) -> Result<Vec<GpuInfo>, String> {
        let pci_entries = lspci_entries();
        let mut gpus = Vec::new();
        let cards = match fs::read_dir("/sys/class/drm") {
            Ok(cards) => cards,
            Err(error) => {
                tracing::warn!("Unable to enumerate Linux GPUs: {error}");
                return Ok(Vec::new());
            }
        };
        for card in cards.flatten() {
            let card_name = card.file_name().to_string_lossy().to_string();
            if !card_name.starts_with("card") || card_name.contains('-') {
                continue;
            }
            let index = card_name
                .trim_start_matches("card")
                .parse::<usize>()
                .unwrap_or(0);
            let device_path = card.path().join("device");
            if !device_path.exists() {
                continue;
            }
            let vendor = read_text(device_path.join("vendor")).unwrap_or_default();
            let pci_address = fs::canonicalize(&device_path).ok().and_then(|path| {
                path.file_name()
                    .map(|name| name.to_string_lossy().to_lowercase())
            });
            let pci_entry = pci_address
                .as_ref()
                .and_then(|address| pci_entries.get(address));
            let vendor_name = match vendor.as_str() {
                "0x1002" => "AMD",
                "0x10de" => "NVIDIA",
                "0x8086" => "Intel",
                _ => "GPU",
            };
            let product_name = read_text(device_path.join("product_name"))
                .or_else(|| read_text(device_path.join("model_name")));

            // Priority: lspci Subsystem model (specific board, e.g. "Radeon RX 9070 XT"),
            // then lspci device name, then kernel product_name (chip family).
            let subsystem_model = pci_entry
                .and_then(|entry| entry.subsystem.as_deref())
                .and_then(subsystem_model);
            let pci_name = pci_entry.map(|entry| entry.name.clone());

            let label = subsystem_model
                .or_else(|| {
                    pci_name.as_deref().map(|name| {
                        name.replace(
                            Regex::new(
                                r"(?i)^(?:Advanced Micro Devices, Inc\. \[AMD/ATI\]|Inc\. \[AMD/ATI\]|NVIDIA Corporation|Intel Corporation)\s+",
                            )
                            .unwrap()
                            .as_str(),
                            "",
                        )
                        .trim()
                        .to_string()
                    })
                })
                .or_else(|| {
                    product_name.as_deref().map(|name| {
                        name.replace(
                            Regex::new(r"(?i)^Navi\s+48\b.*\b9070\s*XT\b.*$")
                                .unwrap()
                                .as_str(),
                            "Radeon RX 9070 XT",
                        )
                    })
                })
                .unwrap_or_else(|| {
                    pci_address
                        .as_ref()
                        .map(|address| format!("{vendor_name} GPU ({address})"))
                        .unwrap_or_else(|| format!("{vendor_name} GPU {index}"))
                });
            let usage = read_text(device_path.join("gpu_busy_percent"))
                .and_then(|value| value.parse::<f64>().ok())
                .filter(|value| (0.0..=100.0).contains(value));
            let memory_total = read_text(device_path.join("mem_info_vram_total"))
                .and_then(|value| value.parse::<u64>().ok())
                .filter(|value| *value > 0);
            let memory_used = read_text(device_path.join("mem_info_vram_used"))
                .and_then(|value| value.parse::<u64>().ok());
            gpus.push(GpuInfo {
                id: card_name,
                label,
                usage,
                memory_used_bytes: match (memory_total, memory_used) {
                    (Some(_), Some(used)) => Some(used),
                    _ => None,
                },
                memory_total_bytes: memory_total.unwrap_or(0),
            });
        }
        gpus.sort_by(|left, right| left.label.cmp(&right.label));
        Ok(gpus)
    }

    fn get_fullscreen_app(&self) -> Result<Option<FullscreenApp>, String> {
        if env::var("XDG_SESSION_TYPE")
            .unwrap_or_default()
            .eq_ignore_ascii_case("wayland")
        {
            return Ok(None);
        }
        let output = match command_output("xprop", &["-root", "_NET_ACTIVE_WINDOW"]) {
            Ok(output) => output,
            Err(_) => return Ok(None),
        };
        let window_id = Regex::new(r"window id # (0x[0-9a-f]+)")
            .unwrap()
            .captures(&output)
            .and_then(|capture| capture.get(1))
            .map(|value| value.as_str().to_string());
        let Some(window_id) = window_id.filter(|value| value != "0x0") else {
            return Ok(None);
        };
        let output = match command_output(
            "xprop",
            &[
                "-id",
                &window_id,
                "_NET_WM_STATE",
                "_NET_WM_PID",
                "_NET_WM_NAME",
                "WM_NAME",
            ],
        ) {
            Ok(output) => output,
            Err(_) => return Ok(None),
        };
        if !output.contains("_NET_WM_STATE_FULLSCREEN") {
            return Ok(None);
        }
        let process_id = Regex::new(r"_NET_WM_PID\(CARDINAL\)\s*=\s*(\d+)")
            .unwrap()
            .captures(&output)
            .and_then(|capture| capture.get(1))
            .and_then(|value| value.as_str().parse::<u32>().ok())
            .filter(|process_id| *process_id > 0);
        let Some(process_id) = process_id else {
            return Ok(None);
        };
        let process_path = PathBuf::from(format!("/proc/{process_id}"));
        let executable_path = match fs::read_link(process_path.join("exe")) {
            Ok(path) => path.to_string_lossy().to_string(),
            Err(_) => return Ok(None),
        };
        let process_name = Path::new(&executable_path)
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .to_string();
        let title_regex = Regex::new(r#"_NET_WM_NAME\([^)]*\)\s*=\s*"([^"]*)""#).unwrap();
        let title_fallback = Regex::new(r#"WM_NAME\([^)]*\)\s*=\s*"([^"]*)""#).unwrap();
        let window_title = title_regex
            .captures(&output)
            .or_else(|| title_fallback.captures(&output))
            .and_then(|capture| capture.get(1))
            .map(|value| value.as_str().to_string())
            .unwrap_or_default();
        let steam_app_id = fs::read(process_path.join("environ"))
            .ok()
            .and_then(|bytes| {
                String::from_utf8_lossy(&bytes)
                    .split('\0')
                    .find_map(|entry| {
                        ["STEAM_COMPAT_APP_ID=", "SteamAppId=", "SteamGameId="]
                            .iter()
                            .find_map(|prefix| entry.strip_prefix(prefix))
                            .filter(|value| value.bytes().all(|byte| byte.is_ascii_digit()))
                            .map(str::to_string)
                    })
            });
        Ok(Some(FullscreenApp {
            process_id,
            process_name,
            executable_path,
            window_title,
            steam_app_id,
        }))
    }

    fn get_running_steam_game(&self) -> Result<Option<FullscreenApp>, String> {
        let installs = get_steam_game_installs()?;
        let installs_by_id: HashMap<_, _> = installs
            .iter()
            .map(|install| (install.app_id.as_str(), install))
            .collect();
        let processes = fs::read_dir("/proc")
            .map_err(|error| format!("Unable to enumerate processes: {error}"))?;

        for process in processes.flatten() {
            let Some(process_id) = process
                .file_name()
                .to_str()
                .and_then(|value| value.parse::<u32>().ok())
                .filter(|process_id| *process_id > 0)
            else {
                continue;
            };
            let process_path = process.path();
            let Ok(executable_path) = fs::read_link(process_path.join("exe")) else {
                continue;
            };
            let executable_path_text = executable_path.to_string_lossy();
            let executable_path_without_deleted = executable_path_text
                .strip_suffix(" (deleted)")
                .unwrap_or(&executable_path_text);
            let executable_path_for_match = Path::new(executable_path_without_deleted);
            let path_match = installs
                .iter()
                .find(|install| executable_path_for_match.starts_with(Path::new(&install.path)));
            let steam_app_id = fs::read(process_path.join("environ"))
                .ok()
                .and_then(|environment| steam_app_id_from_environment(&environment))
                .filter(|app_id| installs_by_id.contains_key(app_id.as_str()));
            if path_match
                .zip(steam_app_id.as_deref())
                .is_some_and(|(install, app_id)| install.app_id != app_id)
            {
                continue;
            }
            let Some(install) = path_match.or_else(|| {
                steam_app_id
                    .as_deref()
                    .and_then(|app_id| installs_by_id.get(app_id).copied())
            }) else {
                continue;
            };
            let process_name = if path_match.is_some() {
                executable_path_for_match
                    .file_name()
                    .map(|name| name.to_string_lossy().to_string())
            } else {
                game_executable_process_name(
                    Path::new(&install.path),
                    &process_path,
                    &executable_path,
                )
            };
            let Some(process_name) = process_name else {
                continue;
            };

            return Ok(Some(FullscreenApp {
                process_id,
                process_name,
                executable_path: executable_path.to_string_lossy().to_string(),
                window_title: String::new(),
                steam_app_id: Some(install.app_id.clone()),
            }));
        }
        Ok(None)
    }

    fn get_steam_game_installs(&self, api_key: Option<&str>) -> Result<Vec<SteamGameInstall>, String> {
        let mut installs = get_steam_game_installs()?;

        if let Some(api_key) = api_key {
            let client = Client::new();

            tracing::info!(
                "Steam API key provided, looking up names for {} game installs",
                installs.len()
            );

            // Seed cache with names/avatars already found from loginusers.vdf.
            // Don't overwrite existing cache entries (which may have avatars
            // from a previous Steam Web API lookup).
            {
                let mut cache = self.steam_names_cache.lock().unwrap();
                for install in &installs {
                    if let (Some(user_id), Some(name)) =
                        (&install.steam_user_id, &install.steam_user_name)
                    {
                        cache
                            .entry(user_id.clone())
                            .or_insert_with(|| SteamUserInfo {
                                name: name.clone(),
                                avatar: install.steam_user_avatar.clone(),
                            });
                    }
                }
            }

            let installs_with_id: Vec<&SteamGameInstall> = installs
                .iter()
                .filter(|install| install.steam_user_id.is_some())
                .collect();
            tracing::info!(
                "{} of {} installs have a steam_user_id",
                installs_with_id.len(),
                installs.len()
            );

            let mut unknown_ids: Vec<String> = installs
                .iter()
                .filter_map(|install| install.steam_user_id.clone())
                .filter(|id| {
                    let cache = self.steam_names_cache.lock().unwrap();
                    let cache_entry = cache.get(id);
                    cache_entry
                        .map(|info| info.name.is_empty() || info.avatar.is_none())
                        .unwrap_or(true)
                })
                .collect();
            unknown_ids.sort();
            unknown_ids.dedup();

            tracing::info!(
                "{} unknown Steam user ID(s) to look up",
                unknown_ids.len()
            );

            // Always apply cached names/avatars to installs so they display
            // even when all IDs are already in cache.
            apply_steam_names_to_installs(&mut installs, &self.steam_names_cache);

            if !unknown_ids.is_empty() {
                tracing::info!(
                    "Looking up {} unknown Steam user ID(s) via Steam Web API",
                    unknown_ids.len()
                );
                let fetched = fetch_steam_user_names(&client, api_key, &unknown_ids);
                tracing::info!(
                    "Steam Web API returned {} user name(s)",
                    fetched.len()
                );
                {
                    let mut cache = self.steam_names_cache.lock().unwrap();
                    for (id, info) in &fetched {
                        cache.insert(id.clone(), info.clone());
                    }
                    save_steam_names_cache(&steam_user_cache_path(), &cache);
                }

                // Re-apply cache after API lookup added new entries.
                apply_steam_names_to_installs(&mut installs, &self.steam_names_cache);
            }
        } else {
            tracing::warn!("No Steam API key provided, skipping user name lookup");
        }

        Ok(installs)
    }

    fn get_games_with_monitoring_installed(
        &self,
        games: Vec<SteamGame>,
    ) -> Result<Vec<SteamGame>, String> {
        self.read_games_with_monitoring_installed(games)
    }

    fn get_monitoring_helper_status(&self) -> Result<MonitoringHelperStatus, String> {
        let mut candidates: Vec<PathBuf> = env::var_os("PATH")
            .unwrap_or_default()
            .to_string_lossy()
            .split(':')
            .filter(|path| !path.is_empty())
            .map(|path| PathBuf::from(path).join("mangohud"))
            .collect();
        let home = env::var_os("HOME").map(PathBuf::from).unwrap_or_default();
        candidates.extend([
            PathBuf::from("/usr/bin/mangohud"),
            PathBuf::from("/usr/local/bin/mangohud"),
            home.join(".local/bin/mangohud"),
        ]);
        let installed = candidates.iter().any(|path| {
            fs::metadata(path)
                .map(|metadata| metadata.is_file() && metadata.mode() & 0o111 != 0)
                .unwrap_or(false)
        });
        Ok(MonitoringHelperStatus {
            name: "MangoHud".into(),
            installed,
        })
    }

    fn set_game_monitoring(
        &self,
        game: SteamGame,
        enabled: bool,
    ) -> Result<Option<String>, String> {
        self.update_game_monitoring(game, enabled)
    }

    fn get_memory_info(&self) -> Result<MemoryInfo, String> {
        let memory = fs::read_to_string("/proc/meminfo")
            .map_err(|error| format!("Unable to read /proc/meminfo: {error}"))?;
        let total_kb = meminfo_value(&memory, "MemTotal").unwrap_or(0);
        let available_kb = meminfo_value(&memory, "MemAvailable");
        if total_kb == 0 || available_kb.is_none() {
            return Ok(MemoryInfo {
                used_bytes: 0,
                total_bytes: 0,
            });
        }
        Ok(MemoryInfo {
            used_bytes: total_kb.saturating_sub(available_kb.unwrap_or(0)) * 1024,
            total_bytes: total_kb * 1024,
        })
    }

    fn get_process_memory_bytes(&self) -> Result<u64, String> {
        let status = fs::read_to_string("/proc/self/status")
            .map_err(|error| format!("Unable to read process memory usage: {error}"))?;
        status
            .lines()
            .find_map(|line| {
                let value = line.strip_prefix("VmRSS:")?.split_whitespace().next()?;
                value.parse::<u64>().ok()?.checked_mul(1024)
            })
            .ok_or_else(|| "Unable to determine process resident memory".to_string())
    }

    fn get_disks(&self) -> Result<Vec<DiskInfo>, String> {
        get_disk_info()
    }

    fn get_current_music_track(&self) -> Result<Option<MusicTrack>, String> {
        get_current_music_track()
    }

    fn send_music_command(&self, command: &str, player: Option<&str>) -> Result<(), String> {
        send_music_command(command, player)
    }

    fn get_master_volume(&self) -> Result<u32, String> {
        get_master_volume()
    }

    fn set_master_volume(&self, volume_percent: u32) -> Result<u32, String> {
        set_master_volume(volume_percent)
    }

    fn get_audio_applications(&self) -> Result<Vec<AudioApplication>, String> {
        get_audio_applications()
    }

    fn set_audio_application_volume(&self, id: &str, volume_percent: u32) -> Result<(), String> {
        set_audio_application_volume(id, volume_percent)
    }
}

fn apply_steam_names_to_installs(
    installs: &mut [SteamGameInstall],
    cache: &Mutex<HashMap<String, SteamUserInfo>>,
) {
    for install in installs.iter_mut() {
        if let Some(user_id) = &install.steam_user_id {
            if let Some(info) = cache.lock().unwrap().get(user_id).cloned() {
                if install.steam_user_name.is_none() {
                    install.steam_user_name = Some(info.name);
                }
                if install.steam_user_avatar.is_none() {
                    install.steam_user_avatar = info.avatar;
                }
            }
        }
    }
}

fn steam_user_cache_path() -> PathBuf {
    let home = env::var_os("HOME").map(PathBuf::from).unwrap_or_else(|| PathBuf::from("/home"));
    let dir = home.join(".local").join("share").join("panel-control");
    let _ = fs::create_dir_all(&dir);
    dir.join("steam-user-cache.json")
}

fn load_steam_names_cache(path: &Path) -> HashMap<String, SteamUserInfo> {
    match fs::read_to_string(path) {
        Ok(contents) => serde_json::from_str(&contents).unwrap_or_default(),
        Err(_) => HashMap::new(),
    }
}

fn save_steam_names_cache(path: &Path, cache: &HashMap<String, SteamUserInfo>) {
    if let Ok(json) = serde_json::to_string_pretty(cache) {
        let _ = fs::write(path, json);
    }
}

const STEAMID64_OFFSET: i64 = 76561197960265728;
const STEAM_API_BASE: &str = "https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/";

fn fetch_steam_user_names(
    client: &reqwest::blocking::Client,
    api_key: &str,
    account_ids: &[String],
) -> HashMap<String, SteamUserInfo> {
    if account_ids.is_empty() {
        return HashMap::new();
    }

    let steam_ids: Vec<String> = account_ids
        .iter()
        .filter_map(|id| id.parse::<i64>().ok())
        .filter(|&id| id > 0)
        .map(|id| (id + STEAMID64_OFFSET).to_string())
        .collect();

    if steam_ids.is_empty() {
        return HashMap::new();
    }

    tracing::info!(
        "Looking up {} Steam user(s) via Steam Web API",
        steam_ids.len()
    );

    let url = format!(
        "{}?key={}&format=json&steamids={}",
        STEAM_API_BASE,
        api_key,
        steam_ids.join(",")
    );

    let response = match client.get(url).timeout(std::time::Duration::from_secs(10)).send() {
        Ok(response) => response,
        Err(error) => {
            tracing::warn!("Steam API request failed: {error}");
            return HashMap::new();
        }
    };

    let status = response.status();
    if !status.is_success() {
        tracing::warn!("Steam API returned status {status} for API key (length {})", api_key.len());
        return HashMap::new();
    }

    let data: serde_json::Value = match response.json() {
        Ok(data) => data,
        Err(error) => {
            tracing::warn!("Steam API response parse failed: {error}");
            return HashMap::new();
        }
    };

    let mut users = HashMap::new();
    let players = data
        .get("response")
        .and_then(|r| r.get("players"))
        .and_then(|p| p.as_array());
    if let Some(players) = players {
        for player in players {
            let steamid = player
                .get("steamid")
                .and_then(|s| s.as_str())
                .and_then(|s| s.parse::<i64>().ok());
            let personaname = player
                .get("personaname")
                .and_then(|s| s.as_str());
            let avatarfull = player
                .get("avatarfull")
                .and_then(|s| s.as_str());
            if let (Some(steamid), Some(name)) = (steamid, personaname) {
                let account_id = (steamid - STEAMID64_OFFSET).to_string();
                if !name.is_empty() {
                    users.insert(
                        account_id,
                        SteamUserInfo {
                            name: name.to_string(),
                            avatar: avatarfull.map(|s| s.to_string()),
                        },
                    );
                }
            }
        }
    }
    tracing::info!("Found {} Steam user name(s) from API", users.len());
    users
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_rust_host_resident_memory() {
        let memory_bytes = ArchBackend::new()
            .get_process_memory_bytes()
            .expect("process resident memory");
        assert!(memory_bytes > 0);
    }

    #[test]
    fn reads_steam_game_id_from_process_environment() {
        let environment = b"PATH=/usr/bin\0STEAM_COMPAT_APP_ID=not-an-id\0SteamGameId=235460\0";
        assert_eq!(
            steam_app_id_from_environment(environment).as_deref(),
            Some("235460")
        );
        assert_eq!(steam_app_id_from_environment(b"PATH=/usr/bin\0"), None);
    }

    #[test]
    fn resolves_monitoring_config_for_the_requested_steam_user() {
        let root = env::temp_dir().join(format!(
            "panel-control-steam-users-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .expect("system clock")
                .as_nanos()
        ));
        let first = root.join("userdata/100/config/localconfig.vdf");
        let second = root.join("userdata/200/config/localconfig.vdf");
        fs::create_dir_all(first.parent().expect("profile config directory"))
            .expect("create first profile");
        fs::create_dir_all(second.parent().expect("profile config directory"))
            .expect("create second profile");
        fs::write(&first, "{}").expect("write first profile config");
        fs::write(&second, "{}").expect("write second profile config");

        assert_eq!(
            find_steam_user_config_path(std::slice::from_ref(&root), Some("200"))
                .expect("requested Steam profile config"),
            second
        );

        fs::remove_dir_all(root).expect("remove temporary Steam profile tree");
    }

    #[test]
    fn parses_unicode_steam_values_and_launch_options() {
        let contents = "\"UserLocalConfigStore\" {\n\
            \"Software\" {\n\
                \"Valve\" {\n\
                    \"Steam\" {\n\
                        \"apps\" {\n\
                            \"235460\" {\n\
                                \"name\" \"メタルギア\"\n\
                                \"LaunchOptions\" \"MANGOHUD_CONFIG=alpha=0,autostart_log=1,output_folder=$HOME/.local/share/panel-control/mangohud mangohud %command%\"\n\
                            }\n\
                        }\n\
                    }\n\
                }\n\
            }\n\
        }";
        let root = parse_vdf(contents).expect("valid VDF");
        let game = find_vdf_node(
            &root,
            &[
                "UserLocalConfigStore",
                "Software",
                "Valve",
                "Steam",
                "apps",
                "235460",
            ],
        )
        .expect("game node");
        assert_eq!(
            game.children
                .iter()
                .find(|child| child.key == "name")
                .and_then(|node| node.value.as_deref()),
            Some("メタルギア")
        );
        let options = game
            .children
            .iter()
            .find(|child| child.key == "LaunchOptions")
            .and_then(|node| node.value.as_deref())
            .expect("launch options");
        assert!(is_panel_control_managed_command(options));
    }

    #[test]
    fn inserts_launch_options_without_overwriting_other_games() {
        let contents = "\"UserLocalConfigStore\" {\n\
            \"Software\" {\n\
                \"Valve\" {\n\
                    \"Steam\" {\n\
                        \"apps\" {\n\
                            \"235460\" {\n\
                                \"name\" \"Game\"\n\
                            }\n\
                        }\n\
                    }\n\
                }\n\
            }\n\
        }";
        let root = parse_vdf(contents).expect("valid VDF");
        let updated = insert_launch_options(
            contents,
            &root,
            "235460",
            "MANGOHUD_CONFIG=test mangohud %command%",
            Path::new("localconfig.vdf"),
        )
        .expect("launch options inserted");
        let parsed = parse_vdf(&updated).expect("updated VDF");
        let app = find_vdf_node(
            &parsed,
            &[
                "UserLocalConfigStore",
                "Software",
                "Valve",
                "Steam",
                "apps",
                "235460",
            ],
        )
        .expect("game node remains");
        assert_eq!(
            app.children
                .iter()
                .find(|node| node.key == "LaunchOptions")
                .and_then(|node| node.value.as_deref()),
            Some("MANGOHUD_CONFIG=test mangohud %command%")
        );
    }

    #[test]
    fn handles_case_insensitive_apps_section_in_localconfig() {
        let contents = "\"UserLocalConfigStore\" {\n\
            \"Software\" {\n\
                \"Valve\" {\n\
                    \"Steam\" {\n\
                        \"Apps\" {\n\
                            \"730\" {\n\
                                \"LaunchOptions\" \"\"\n\
                            }\n\
                        }\n\
                    }\n\
                }\n\
            }\n\
        }";
        let root = parse_vdf(contents).expect("valid VDF");
        let app = find_vdf_node(
            &root,
            &[
                "UserLocalConfigStore",
                "Software",
                "Valve",
                "Steam",
                "apps",
                "730",
            ],
        )
        .expect("app node found with case-insensitive search");
        assert!(app
            .children
            .iter()
            .any(|child| child.key.eq_ignore_ascii_case("launchoptions")));
    }
}
