use crate::backend::{
    AudioApplication, CpuInfo, DiskInfo, FullscreenApp, GpuInfo, MemoryInfo,
    MonitoringHelperStatus, MusicTrack, OsBackend, SteamGame, SteamGameInstall,
};
use base64::{engine::general_purpose::STANDARD, Engine};
use regex::Regex;
use serde_json::Value;
use std::{
    collections::{BTreeMap, HashMap},
    env,
    ffi::CString,
    fs,
    os::unix::{ffi::OsStrExt, fs::MetadataExt},
    path::{Path, PathBuf},
    process::Command,
    sync::Mutex,
    time::Duration,
};
use wait_timeout::ChildExt;

const MANGOHUD_COMMAND: &str = "MANGOHUD_CONFIG=alpha=0,background_alpha=0,read_cfg,autostart_log=1,log_interval=500,output_folder=$HOME/.local/share/panel-control/mangohud mangohud %command%";
const PANEL_CONTROL_OUTPUT_FOLDER: &str = "output_folder=$HOME/.local/share/panel-control/mangohud";

#[derive(Clone, Copy, Default)]
struct CpuTimes {
    idle: u64,
    total: u64,
}

#[derive(Default)]
struct VdfNode {
    key: String,
    value: Option<String>,
    value_start: Option<usize>,
    value_end: Option<usize>,
    close_start: Option<usize>,
    children: Vec<VdfNode>,
}

#[derive(Clone)]
struct VdfToken {
    value: String,
    start: usize,
    end: usize,
    kind: VdfTokenKind,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum VdfTokenKind {
    Value,
    Open,
    Close,
}

pub struct ArchBackend {
    previous_cpu_times: Mutex<HashMap<String, CpuTimes>>,
}

impl ArchBackend {
    pub fn new() -> Self {
        Self {
            previous_cpu_times: Mutex::new(read_cpu_times().unwrap_or_default()),
        }
    }

    fn get_steam_user_config_path(&self) -> Result<PathBuf, String> {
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

    fn read_games_with_monitoring_installed(
        &self,
        games: Vec<SteamGame>,
    ) -> Result<Vec<SteamGame>, String> {
        let config_path = match self.get_steam_user_config_path() {
            Ok(path) => path,
            Err(_) => return Ok(Vec::new()),
        };
        let contents = match fs::read_to_string(config_path) {
            Ok(contents) => contents,
            Err(_) => return Ok(Vec::new()),
        };
        let root = match parse_vdf(&contents) {
            Ok(root) => root,
            Err(_) => return Ok(Vec::new()),
        };
        Ok(games
            .into_iter()
            .filter(|game| {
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
                        .find(|child| child.key == "LaunchOptions")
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
        let config_path = self.get_steam_user_config_path()?;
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
                .find(|child| child.key == "LaunchOptions")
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
            } else if trailing_options.is_empty() {
                MANGOHUD_COMMAND.to_string()
            } else {
                format!("{MANGOHUD_COMMAND} {trailing_options}")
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
                .find(|child| child.key == "LaunchOptions")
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
        Ok(CpuInfo {
            usage,
            speed_mhz,
            core_usage,
        })
    }

    fn get_cpu_temperature_c(&self) -> Result<Option<f64>, String> {
        Ok(self.read_cpu_temperature_c())
    }

    fn get_gpu_temperature_c(&self) -> Result<Option<f64>, String> {
        Ok(self.read_gpu_temperature_c())
    }

    fn get_gpus(&self) -> Result<Vec<GpuInfo>, String> {
        let pci_names = lspci_names();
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
            let pci_name = pci_address
                .as_ref()
                .and_then(|address| pci_names.get(address))
                .cloned();
            let vendor_name = match vendor.as_str() {
                "0x1002" => "AMD",
                "0x10de" => "NVIDIA",
                "0x8086" => "Intel",
                _ => "GPU",
            };
            let product_name = read_text(device_path.join("product_name"))
                .or_else(|| read_text(device_path.join("model_name")));
            let label = product_name
                .or(pci_name)
                .unwrap_or_else(|| {
                    pci_address
                        .as_ref()
                        .map(|address| format!("{vendor_name} GPU ({address})"))
                        .unwrap_or_else(|| format!("{vendor_name} GPU {index}"))
                })
                .replace(
                    Regex::new(r"(?i)^Navi\s+48\b.*\b9070\s*XT\b.*$")
                        .unwrap()
                        .as_str(),
                    "Radeon RX 9070 XT",
                );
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

    fn get_steam_game_installs(&self) -> Result<Vec<SteamGameInstall>, String> {
        get_steam_game_installs()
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

    fn get_disks(&self) -> Result<Vec<DiskInfo>, String> {
        get_disk_info()
    }

    fn get_current_music_track(&self) -> Result<Option<MusicTrack>, String> {
        get_current_music_track()
    }

    fn send_music_command(&self, command: &str) -> Result<(), String> {
        send_music_command(command)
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

    fn get_desktop_background_data_url(&self) -> Result<Option<String>, String> {
        get_desktop_background_data_url()
    }
}

fn read_cpu_times() -> Result<HashMap<String, CpuTimes>, String> {
    let stat = fs::read_to_string("/proc/stat")
        .map_err(|error| format!("Unable to read /proc/stat: {error}"))?;
    let mut times = HashMap::new();
    for line in stat.lines() {
        let mut fields = line.split_whitespace();
        let Some(name) = fields.next().filter(|name| name.starts_with("cpu")) else {
            continue;
        };
        let values: Vec<u64> = fields.filter_map(|value| value.parse().ok()).collect();
        if values.len() < 4 {
            continue;
        }
        let idle = values[3].saturating_add(values.get(4).copied().unwrap_or(0));
        let total = values.iter().copied().sum();
        times.insert(name.to_string(), CpuTimes { idle, total });
    }
    Ok(times)
}

fn cpu_usage(previous: Option<&CpuTimes>, current: Option<&CpuTimes>) -> f64 {
    let (Some(previous), Some(current)) = (previous, current) else {
        return 0.0;
    };
    let total_delta = current.total.saturating_sub(previous.total);
    if total_delta == 0 {
        return 0.0;
    }
    let idle_delta = current.idle.saturating_sub(previous.idle);
    (100.0 * (1.0 - idle_delta as f64 / total_delta as f64)).clamp(0.0, 100.0)
}

fn read_text(path: impl AsRef<Path>) -> Option<String> {
    fs::read_to_string(path)
        .ok()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
}

fn read_temperature(path: impl AsRef<Path>) -> Option<f64> {
    read_text(path)
        .and_then(|value| value.parse::<f64>().ok())
        .map(|value| value / 1000.0)
        .filter(|value| value.is_finite() && (0.0..=150.0).contains(value))
}

fn collect_sensor_temperatures(path: &Path, temperatures: &mut Vec<f64>) {
    let Ok(files) = fs::read_dir(path) else {
        return;
    };
    for file in files.flatten() {
        if Regex::new(r"^temp\d+_input$")
            .unwrap()
            .is_match(&file.file_name().to_string_lossy())
        {
            if let Some(value) = read_temperature(file.path()) {
                temperatures.push(value);
            }
        }
    }
}

fn command_output(program: &str, args: &[&str]) -> Result<String, String> {
    let mut child = Command::new(program)
        .args(args)
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .spawn()
        .map_err(|error| format!("Unable to run {program}: {error}"))?;
    if child
        .wait_timeout(Duration::from_secs(5))
        .map_err(|error| format!("Unable to wait for {program}: {error}"))?
        .is_none()
    {
        child
            .kill()
            .map_err(|error| format!("Unable to stop timed out {program}: {error}"))?;
        let _ = child.wait();
        return Err(format!("{program} timed out"));
    }
    let output = child
        .wait_with_output()
        .map_err(|error| format!("Unable to read {program} output: {error}"))?;
    if !output.status.success() {
        return Err(format!(
            "{program} exited with {}: {}",
            output.status,
            String::from_utf8_lossy(&output.stderr).trim()
        ));
    }
    Ok(String::from_utf8_lossy(&output.stdout).to_string())
}

fn lspci_names() -> HashMap<String, String> {
    let Ok(output) = command_output("lspci", &["-D"]) else {
        return HashMap::new();
    };
    let regex = Regex::new(
        r"(?i)^([0-9a-f]{4}:[0-9a-f]{2}:[0-9a-f]{2}\.[0-7])\s+[^:]+:\s+(.+?)(?:\s+\(rev [^)]+\))?$",
    )
    .unwrap();
    output
        .lines()
        .filter_map(|line| {
            let capture = regex.captures(line)?;
            let address = capture.get(1)?.as_str().to_lowercase();
            let name = capture
                .get(2)?
                .as_str()
                .replace(
                    Regex::new(r"(?i)^(?:Advanced Micro Devices, Inc\. \[AMD/ATI\]|NVIDIA Corporation|Intel Corporation)\s+")
                        .unwrap()
                        .as_str(),
                    "",
                );
            Some((address, name))
        })
        .collect()
}

fn meminfo_value(contents: &str, key: &str) -> Option<u64> {
    contents.lines().find_map(|line| {
        let (name, value) = line.split_once(':')?;
        (name == key).then(|| value.split_whitespace().next()?.parse().ok())?
    })
}

fn is_panel_control_managed_command(options: &str) -> bool {
    let Some(capture) = Regex::new(r"(?i)^MANGOHUD_CONFIG=(\S+)\s+mangohud\s+%command%(?:\s+|$)")
        .unwrap()
        .captures(options)
    else {
        return false;
    };
    let config = capture
        .get(1)
        .map(|value| value.as_str())
        .unwrap_or_default();
    config.split(',').any(|value| value == "autostart_log=1")
        && config
            .split(',')
            .any(|value| value == PANEL_CONTROL_OUTPUT_FOLDER)
}

fn strip_mangohud_prefix(options: &str) -> String {
    Regex::new(r"(?i)^(?:MANGOHUD_CONFIG=\S+\s+)?mangohud\s+%command%(?:\s+|$)")
        .unwrap()
        .replace(options, "")
        .trim_start()
        .to_string()
}

fn ensure_steam_is_not_running() -> Result<(), String> {
    let processes =
        fs::read_dir("/proc").map_err(|error| format!("Unable to inspect processes: {error}"))?;
    for process in processes.flatten() {
        if !process
            .file_name()
            .to_string_lossy()
            .bytes()
            .all(|byte| byte.is_ascii_digit())
        {
            continue;
        }
        let name = read_text(process.path().join("comm")).unwrap_or_default();
        if name.eq_ignore_ascii_case("steam") || name.eq_ignore_ascii_case("steamwebhelper") {
            return Err("Fully quit Steam before changing per-game monitoring settings".into());
        }
    }
    Ok(())
}

fn parse_vdf(contents: &str) -> Result<Vec<VdfNode>, String> {
    let tokens = tokenize_vdf(contents)?;
    let mut index = 0;
    let nodes = parse_vdf_object(&tokens, &mut index, false)?;
    if index != tokens.len() {
        return Err("Unexpected closing token in Steam VDF".into());
    }
    Ok(nodes)
}

fn parse_vdf_object(
    tokens: &[VdfToken],
    index: &mut usize,
    nested: bool,
) -> Result<Vec<VdfNode>, String> {
    let mut nodes = Vec::new();
    while *index < tokens.len() && tokens[*index].kind != VdfTokenKind::Close {
        let key = tokens
            .get(*index)
            .filter(|token| token.kind == VdfTokenKind::Value)
            .ok_or_else(|| "Invalid Steam VDF key".to_string())?
            .value
            .clone();
        *index += 1;
        let next = tokens
            .get(*index)
            .ok_or_else(|| "Missing Steam VDF value".to_string())?
            .clone();
        *index += 1;
        match next.kind {
            VdfTokenKind::Open => {
                let children = parse_vdf_object(tokens, index, true)?;
                let close = tokens
                    .get(*index)
                    .filter(|token| token.kind == VdfTokenKind::Close)
                    .ok_or_else(|| "Unclosed Steam VDF object".to_string())?;
                *index += 1;
                nodes.push(VdfNode {
                    key,
                    close_start: Some(close.start),
                    children,
                    ..VdfNode::default()
                });
            }
            VdfTokenKind::Value => nodes.push(VdfNode {
                key,
                value: Some(next.value),
                value_start: Some(next.start),
                value_end: Some(next.end),
                ..VdfNode::default()
            }),
            VdfTokenKind::Close => return Err("Invalid Steam VDF value".into()),
        }
    }
    if nested && *index >= tokens.len() {
        return Err("Unclosed Steam VDF object".into());
    }
    Ok(nodes)
}

fn tokenize_vdf(contents: &str) -> Result<Vec<VdfToken>, String> {
    let mut tokens = Vec::new();
    let bytes = contents.as_bytes();
    let mut index = 0;
    while index < bytes.len() {
        if bytes[index].is_ascii_whitespace() {
            index += 1;
            continue;
        }
        if bytes[index] == b'/' && bytes.get(index + 1) == Some(&b'/') {
            index = contents[index..]
                .find('\n')
                .map(|offset| index + offset + 1)
                .unwrap_or(bytes.len());
            continue;
        }
        let start = index;
        match bytes[index] {
            b'{' | b'}' => {
                let kind = if bytes[index] == b'{' {
                    VdfTokenKind::Open
                } else {
                    VdfTokenKind::Close
                };
                tokens.push(VdfToken {
                    value: (bytes[index] as char).to_string(),
                    start,
                    end: start + 1,
                    kind,
                });
                index += 1;
            }
            b'"' => {
                index += 1;
                let mut value = String::new();
                while index < bytes.len() && bytes[index] != b'"' {
                    if bytes[index] == b'\\' && index + 1 < bytes.len() {
                        index += 1;
                    }
                    let character = contents[index..]
                        .chars()
                        .next()
                        .ok_or_else(|| "Invalid Steam VDF string".to_string())?;
                    value.push(character);
                    index += character.len_utf8();
                }
                if index == bytes.len() {
                    return Err("Unterminated Steam VDF string".into());
                }
                index += 1;
                tokens.push(VdfToken {
                    value,
                    start,
                    end: index,
                    kind: VdfTokenKind::Value,
                });
            }
            _ => {
                while index < bytes.len()
                    && !bytes[index].is_ascii_whitespace()
                    && bytes[index] != b'{'
                    && bytes[index] != b'}'
                {
                    index += 1;
                }
                tokens.push(VdfToken {
                    value: contents[start..index].to_string(),
                    start,
                    end: index,
                    kind: VdfTokenKind::Value,
                });
            }
        }
    }
    Ok(tokens)
}

fn find_vdf_node<'a>(nodes: &'a [VdfNode], keys: &[&str]) -> Option<&'a VdfNode> {
    let (key, remaining) = keys.split_first()?;
    let node = nodes.iter().find(|node| node.key == *key)?;
    if remaining.is_empty() {
        Some(node)
    } else {
        find_vdf_node(&node.children, remaining)
    }
}

fn find_vdf_node_mut<'a>(nodes: &'a mut [VdfNode], keys: &[&str]) -> Option<&'a mut VdfNode> {
    let (key, remaining) = keys.split_first()?;
    let node = nodes.iter_mut().find(|node| node.key == *key)?;
    if remaining.is_empty() {
        Some(node)
    } else {
        find_vdf_node_mut(&mut node.children, remaining)
    }
}

fn escape_vdf_string(value: &str) -> String {
    format!("\"{}\"", value.replace('\\', "\\\\").replace('"', "\\\""))
}

fn insert_launch_options(
    contents: &str,
    root: &[VdfNode],
    app_id: &str,
    options: &str,
    config_path: &Path,
) -> Result<String, String> {
    let apps_path = ["UserLocalConfigStore", "Software", "Valve", "Steam", "apps"];
    let app_path = [
        "UserLocalConfigStore",
        "Software",
        "Valve",
        "Steam",
        "apps",
        app_id,
    ];
    let parent = find_vdf_node(root, &app_path)
        .or_else(|| find_vdf_node(root, &apps_path))
        .or_else(|| {
            find_vdf_node(
                root,
                &["UserLocalConfigStore", "Software", "Valve", "Steam"],
            )
        })
        .and_then(|node| node.close_start)
        .ok_or_else(|| {
            format!(
                "Could not locate Steam app settings in {}",
                config_path.display()
            )
        })?;
    let line_start = contents[..parent]
        .rfind('\n')
        .map(|index| index + 1)
        .unwrap_or(0);
    let indentation: String = contents[line_start..parent]
        .chars()
        .take_while(|character| character.is_whitespace())
        .collect();
    let escaped = escape_vdf_string(options);
    let insertion = if find_vdf_node(root, &app_path).is_some() {
        format!("\n{indentation}\t\"LaunchOptions\"\t\t{escaped}")
    } else if find_vdf_node(root, &apps_path).is_some() {
        format!(
            "\n{indentation}\t\"{app_id}\"\t\t{{\n{indentation}\t\t\t\"LaunchOptions\"\t\t{escaped}\n{indentation}\t\t}}"
        )
    } else {
        format!(
            "\n{indentation}\t\"apps\"\t\t{{\n{indentation}\t\t\t\"{app_id}\"\t\t{{\n{indentation}\t\t\t\t\"LaunchOptions\"\t\t{escaped}\n{indentation}\t\t\t}}\n{indentation}\t\t}}"
        )
    };
    Ok(format!(
        "{}{}{}",
        &contents[..parent],
        insertion,
        &contents[parent..]
    ))
}

fn get_steam_game_installs() -> Result<Vec<SteamGameInstall>, String> {
    let home = env::var_os("HOME").map(PathBuf::from).unwrap_or_default();
    let mut steam_paths = BTreeMap::new();
    if let Some(path) = env::var_os("STEAM_DIR") {
        steam_paths.insert(PathBuf::from(path), ());
    }
    for path in [
        home.join(".steam/steam"),
        home.join(".steam/root"),
        home.join(".local/share/Steam"),
        home.join(".var/app/com.valvesoftware.Steam/.local/share/Steam"),
    ] {
        steam_paths.insert(path, ());
    }

    let library_path_regex = Regex::new(r#""path"\s+"((?:\\.|[^"])*)""#).unwrap();
    let manifest_filename_regex = Regex::new(r"(?i)^appmanifest_(\d+)\.acf$").unwrap();
    let mut installs = BTreeMap::new();
    for steam_path in steam_paths.into_keys() {
        let mut libraries = BTreeMap::new();
        libraries.insert(steam_path.clone(), ());
        if let Ok(contents) =
            fs::read_to_string(steam_path.join("steamapps").join("libraryfolders.vdf"))
        {
            for capture in library_path_regex.captures_iter(&contents) {
                if let Some(path) = capture.get(1).map(|value| decode_vdf_value(value.as_str())) {
                    libraries.insert(PathBuf::from(path), ());
                }
            }
        }
        for library in libraries.into_keys() {
            let steam_apps = library.join("steamapps");
            let Ok(entries) = fs::read_dir(&steam_apps) else {
                continue;
            };
            for entry in entries.flatten() {
                let filename = entry.file_name().to_string_lossy().to_string();
                let Some(app_id) = manifest_filename_regex
                    .captures(&filename)
                    .and_then(|capture| capture.get(1))
                    .map(|value| value.as_str().to_string())
                else {
                    continue;
                };
                let Ok(contents) = fs::read_to_string(entry.path()) else {
                    continue;
                };
                let app_id = get_vdf_value(&contents, "appid").unwrap_or(app_id);
                let name = get_vdf_value(&contents, "name");
                let install_directory = get_vdf_value(&contents, "installdir");
                let (Some(name), Some(install_directory)) = (name, install_directory) else {
                    continue;
                };
                if is_steam_runtime(&name) {
                    continue;
                }
                let install_path = steam_apps.join("common").join(install_directory);
                if !install_path.is_dir() {
                    continue;
                }
                let resolved_path = fs::canonicalize(&install_path).unwrap_or(install_path);
                installs.insert(
                    app_id.clone(),
                    SteamGameInstall {
                        path: resolved_path.to_string_lossy().to_string(),
                        app_id,
                        name,
                    },
                );
            }
        }
    }
    Ok(installs.into_values().collect())
}

fn steam_app_id_from_environment(environment: &[u8]) -> Option<String> {
    String::from_utf8_lossy(environment)
        .split('\0')
        .find_map(|entry| {
            ["STEAM_COMPAT_APP_ID=", "SteamAppId=", "SteamGameId="]
                .iter()
                .find_map(|prefix| entry.strip_prefix(prefix))
                .filter(|value| {
                    !value.is_empty() && value.bytes().all(|byte| byte.is_ascii_digit())
                })
                .map(str::to_string)
        })
}

fn game_executable_process_name(
    install_path: &Path,
    process_path: &Path,
    executable_path: &Path,
) -> Option<String> {
    let executable = executable_path.to_string_lossy();
    let executable = executable.strip_suffix(" (deleted)").unwrap_or(&executable);
    let executable_path = Path::new(executable);
    if executable_path.starts_with(install_path) {
        return executable_path
            .file_name()
            .map(|name| name.to_string_lossy().to_string());
    }

    let mut process_names = Vec::new();
    if let Ok(name) = fs::read_to_string(process_path.join("comm")) {
        process_names.push(name);
    }
    if let Ok(arguments) = fs::read(process_path.join("cmdline")) {
        process_names.extend(
            String::from_utf8_lossy(&arguments)
                .split('\0')
                .map(str::to_string),
        );
    }
    let process_names: Vec<_> = process_names
        .into_iter()
        .filter_map(|name| {
            let normalized = name.replace('\\', "/");
            Path::new(&normalized)
                .file_name()
                .map(|name| name.to_string_lossy().to_lowercase())
        })
        .collect();

    fs::read_dir(install_path)
        .ok()?
        .flatten()
        .find(|entry| {
            entry
                .file_type()
                .map(|kind| kind.is_file())
                .unwrap_or(false)
                && process_names.contains(&entry.file_name().to_string_lossy().to_lowercase())
        })
        .map(|entry| entry.file_name().to_string_lossy().to_string())
}

fn get_vdf_value(contents: &str, key: &str) -> Option<String> {
    let expression =
        Regex::new(&format!(r#""{}"\s+"((?:\\.|[^"])*)""#, regex::escape(key))).ok()?;
    expression
        .captures(contents)
        .and_then(|capture| capture.get(1))
        .map(|value| decode_vdf_value(value.as_str()))
}

fn decode_vdf_value(value: &str) -> String {
    value.replace("\\\"", "\"").replace("\\\\", "\\")
}

fn is_steam_runtime(name: &str) -> bool {
    Regex::new(r"(?i)^(steam linux runtime|proton(?:\s|$)|steamworks common redistributables)")
        .unwrap()
        .is_match(name)
}

fn get_disk_info() -> Result<Vec<DiskInfo>, String> {
    let output = command_output(
        "lsblk",
        &[
            "--json",
            "--bytes",
            "--output",
            "NAME,PATH,TYPE,SIZE,MOUNTPOINTS",
        ],
    )?;
    let parsed: Value =
        serde_json::from_str(&output).map_err(|error| format!("Invalid lsblk output: {error}"))?;
    let mut disks = Vec::new();
    if let Some(devices) = parsed.get("blockdevices").and_then(Value::as_array) {
        for device in devices {
            if device.get("type").and_then(Value::as_str) != Some("disk")
                || device
                    .get("name")
                    .and_then(Value::as_str)
                    .unwrap_or_default()
                    .starts_with("zram")
            {
                continue;
            }
            let total = device.get("size").and_then(Value::as_u64).unwrap_or(0);
            if total == 0 {
                continue;
            }
            let (used, mounted, available) = block_device_usage(device);
            if !mounted {
                continue;
            }
            disks.push(DiskInfo {
                id: device
                    .get("path")
                    .and_then(Value::as_str)
                    .unwrap_or_default()
                    .to_string(),
                label: device
                    .get("name")
                    .and_then(Value::as_str)
                    .unwrap_or_default()
                    .to_string(),
                used_bytes: available.then_some(used),
                total_bytes: total,
            });
        }
    }

    let network_filesystems = [
        "9p",
        "afs",
        "ceph",
        "cifs",
        "davfs",
        "fuse.gvfsd-fuse",
        "fuse.rclone",
        "fuse.sshfs",
        "glusterfs",
        "nfs",
        "nfs4",
        "smb3",
        "sshfs",
    ];
    if let Ok(mounts) = fs::read_to_string("/proc/self/mounts") {
        for line in mounts.lines() {
            let mut fields = line.split_whitespace();
            let (Some(source), Some(raw_mountpoint), Some(filesystem)) =
                (fields.next(), fields.next(), fields.next())
            else {
                continue;
            };
            if !network_filesystems.contains(&filesystem) {
                continue;
            }
            let mountpoint = decode_mount_path(raw_mountpoint);
            let paths = if filesystem == "fuse.gvfsd-fuse" {
                match fs::read_dir(&mountpoint) {
                    Ok(entries) => {
                        let directories: Vec<PathBuf> = entries
                            .flatten()
                            .filter(|entry| {
                                entry.file_type().map(|kind| kind.is_dir()).unwrap_or(false)
                            })
                            .map(|entry| entry.path())
                            .collect();
                        if directories.is_empty() {
                            vec![mountpoint.clone()]
                        } else {
                            directories
                        }
                    }
                    Err(_) => vec![mountpoint.clone()],
                }
            } else {
                vec![mountpoint.clone()]
            };
            for path in paths {
                let stats = stat_path_usage(&path);
                let share = path
                    .strip_prefix(&mountpoint)
                    .unwrap_or(Path::new(""))
                    .to_string_lossy()
                    .trim_start_matches('/')
                    .to_string();
                let label = if filesystem == "fuse.gvfsd-fuse" && !share.is_empty() {
                    share
                        .replace("smb-share:server=", "")
                        .replace(",share=", "/")
                } else {
                    source.to_string()
                };
                disks.push(DiskInfo {
                    id: format!("network:{}", path.display()),
                    label,
                    used_bytes: stats.map(|(used, _)| used),
                    total_bytes: stats.map(|(_, total)| total).unwrap_or(0),
                });
            }
        }
    }
    disks.sort_by(|left, right| left.label.cmp(&right.label));
    Ok(disks)
}

fn block_device_usage(device: &Value) -> (u64, bool, bool) {
    let mut used = 0u64;
    let mut mounted = false;
    let mut available = false;
    if let Some(mountpoints) = device.get("mountpoints").and_then(Value::as_array) {
        for mountpoint in mountpoints.iter().filter_map(Value::as_str) {
            if mountpoint.is_empty() || mountpoint.starts_with('[') {
                continue;
            }
            mounted = true;
            if let Some((mount_used, _)) = stat_path_usage(Path::new(mountpoint)) {
                used = used.saturating_add(mount_used);
                available = true;
            }
            break;
        }
    }
    if let Some(children) = device.get("children").and_then(Value::as_array) {
        for child in children {
            let (child_used, child_mounted, child_available) = block_device_usage(child);
            used = used.saturating_add(child_used);
            mounted |= child_mounted;
            available |= child_available;
        }
    }
    (used, mounted, available)
}

fn stat_path_usage(path: &Path) -> Option<(u64, u64)> {
    let path = CString::new(path.as_os_str().as_bytes()).ok()?;
    let mut stats = unsafe { std::mem::zeroed::<libc::statvfs>() };
    if unsafe { libc::statvfs(path.as_ptr(), &mut stats) } != 0 {
        return None;
    }
    let block_size = stats.f_frsize as u64;
    let total = (stats.f_blocks as u64).saturating_mul(block_size);
    let used = (stats.f_blocks as u64)
        .saturating_sub(stats.f_bavail as u64)
        .saturating_mul(block_size);
    Some((used, total))
}

fn decode_mount_path(path: &str) -> PathBuf {
    PathBuf::from(
        path.replace("\\040", " ")
            .replace("\\011", "\t")
            .replace("\\012", "\n")
            .replace("\\134", "\\"),
    )
}

fn get_master_volume() -> Result<u32, String> {
    if let Ok(output) = command_output("wpctl", &["get-volume", "@DEFAULT_AUDIO_SINK@"]) {
        if let Some(volume) = Regex::new(r"Volume:\s*([\d.]+)")
            .unwrap()
            .captures(&output)
            .and_then(|capture| capture.get(1))
            .and_then(|value| value.as_str().parse::<f64>().ok())
        {
            return Ok((volume * 100.0).round().clamp(0.0, 100.0) as u32);
        }
    }
    let output = command_output("pactl", &["get-sink-volume", "@DEFAULT_SINK@"])
        .map_err(|error| format!("Unable to read system volume: {error}"))?;
    Regex::new(r"(\d+(?:\.\d+)?)%")
        .unwrap()
        .captures(&output)
        .and_then(|capture| capture.get(1))
        .and_then(|value| value.as_str().parse::<f64>().ok())
        .map(|volume| volume.round().clamp(0.0, 100.0) as u32)
        .ok_or_else(|| "Unable to parse the system volume".into())
}

fn set_master_volume(volume_percent: u32) -> Result<u32, String> {
    if volume_percent > 100 {
        return Err("Volume must be between 0 and 100".into());
    }
    let value = format!("{:.2}", volume_percent as f64 / 100.0);
    if command_output("wpctl", &["set-volume", "@DEFAULT_AUDIO_SINK@", &value]).is_err() {
        command_output(
            "pactl",
            &[
                "set-sink-volume",
                "@DEFAULT_SINK@",
                &format!("{volume_percent}%"),
            ],
        )
        .map_err(|error| format!("Unable to set system volume: {error}"))?;
    }
    get_master_volume()
}

fn get_audio_applications() -> Result<Vec<AudioApplication>, String> {
    let output = command_output("pactl", &["list", "sink-inputs"])
        .map_err(|error| format!("Unable to list application audio streams: {error}"))?;
    let block_regex = Regex::new(r"(?m)(?=^Sink Input #\d+)").unwrap();
    let id_regex = Regex::new(r"(?m)^Sink Input #(\d+)").unwrap();
    let name_regex = Regex::new(r#"application\.name\s*=\s*("(?:\\.|[^"])*")"#).unwrap();
    let process_regex = Regex::new(r#"application\.process\.id\s*=\s*"?(\d+)"?"#).unwrap();
    let volume_regex = Regex::new(r"(?s)Volume:.*?(\d+(?:\.\d+)?)%").unwrap();
    let mut applications: BTreeMap<String, (String, Vec<u32>, Vec<f64>)> = BTreeMap::new();
    for block in block_regex.split(&output) {
        let Some(input_id) = id_regex
            .captures(block)
            .and_then(|capture| capture.get(1))
            .and_then(|value| value.as_str().parse::<u32>().ok())
        else {
            continue;
        };
        let Some(raw_name) = name_regex
            .captures(block)
            .and_then(|capture| capture.get(1))
        else {
            continue;
        };
        let name: String = serde_json::from_str(raw_name.as_str())
            .unwrap_or_else(|_| raw_name.as_str().trim_matches('"').to_string());
        let Some(volume) = volume_regex
            .captures(block)
            .and_then(|capture| capture.get(1))
            .and_then(|value| value.as_str().parse::<f64>().ok())
        else {
            continue;
        };
        let process_id = process_regex
            .captures(block)
            .and_then(|capture| capture.get(1))
            .and_then(|value| value.as_str().parse::<u32>().ok());
        let key = process_id
            .map(|pid| format!("process:{pid}:{name}"))
            .unwrap_or_else(|| format!("input:{input_id}"));
        let entry = applications
            .entry(key)
            .or_insert_with(|| (name, Vec::new(), Vec::new()));
        entry.1.push(input_id);
        entry.2.push(volume);
    }
    Ok(applications
        .into_values()
        .map(|(name, ids, volumes)| AudioApplication {
            id: format!(
                "sinks:{}",
                ids.iter().map(u32::to_string).collect::<Vec<_>>().join(",")
            ),
            name,
            volume: (volumes.iter().sum::<f64>() / volumes.len() as f64)
                .round()
                .clamp(0.0, 100.0) as u32,
        })
        .collect())
}

fn set_audio_application_volume(id: &str, volume_percent: u32) -> Result<(), String> {
    if volume_percent > 100 {
        return Err("Volume must be between 0 and 100".into());
    }
    let ids = id
        .strip_prefix("sinks:")
        .ok_or_else(|| "Invalid application volume request".to_string())?
        .split(',')
        .map(|value| {
            let id = value
                .parse::<u32>()
                .map_err(|_| "Invalid application volume request".to_string())?;
            if id == 0 {
                return Err("Invalid application volume request".into());
            }
            Ok::<u32, String>(id)
        })
        .collect::<Result<Vec<_>, _>>()?;
    if ids.is_empty() || ids.len() > 100 {
        return Err("Invalid application volume request".into());
    }
    for id in ids {
        command_output(
            "pactl",
            &[
                "set-sink-input-volume",
                &id.to_string(),
                &format!("{volume_percent}%"),
            ],
        )?;
    }
    Ok(())
}

fn get_current_music_track() -> Result<Option<MusicTrack>, String> {
    let services = mpris_services();
    let mut paused_track = None;
    for service in services {
        let Ok(properties) =
            busctl_properties(&service, &["GetAll", "s", "org.mpris.MediaPlayer2.Player"])
        else {
            continue;
        };
        let status = property_value(&properties, "PlaybackStatus")
            .and_then(Value::as_str)
            .unwrap_or_default();
        if !["Playing", "Paused", "Stopped"].contains(&status) {
            continue;
        }
        let metadata = property_value(&properties, "Metadata").unwrap_or(&Value::Null);
        let title = metadata
            .get("xesam:title")
            .and_then(busctl_data)
            .and_then(Value::as_str)
            .map(str::to_string);
        let artist = metadata
            .get("xesam:artist")
            .and_then(|value| busctl_data(&value).cloned())
            .map(|value| match value {
                Value::Array(values) => values
                    .iter()
                    .filter_map(Value::as_str)
                    .collect::<Vec<_>>()
                    .join(", "),
                Value::String(value) => value.clone(),
                _ => String::new(),
            })
            .filter(|value| !value.is_empty());
        if title.is_none() && artist.is_none() {
            continue;
        }
        let identity = busctl_properties(
            &service,
            &["Get", "ss", "org.mpris.MediaPlayer2", "Identity"],
        )
        .ok()
        .and_then(|value| value.get("data").and_then(Value::as_array).cloned())
        .and_then(|value| value.first().cloned())
        .and_then(|value| {
            busctl_data(&value)
                .and_then(Value::as_str)
                .map(str::to_string)
        })
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty());
        let length = metadata
            .get("mpris:length")
            .and_then(busctl_data)
            .and_then(Value::as_i64)
            .map(|value| (value.max(0) as u64) / 1_000_000);
        let position = property_value(&properties, "Position")
            .and_then(Value::as_i64)
            .map(|value| (value.max(0) as u64) / 1_000_000);
        let track = MusicTrack {
            player: identity.unwrap_or_else(|| {
                service
                    .strip_prefix("org.mpris.MediaPlayer2.")
                    .unwrap_or(&service)
                    .to_string()
            }),
            playback_status: status.to_string(),
            title: title.unwrap_or_else(|| "Unknown Title".into()),
            artist: artist.unwrap_or_else(|| "Unknown Artist".into()),
            album: metadata
                .get("xesam:album")
                .and_then(busctl_data)
                .and_then(Value::as_str)
                .map(str::to_string),
            art_url: metadata
                .get("mpris:artUrl")
                .and_then(busctl_data)
                .and_then(Value::as_str)
                .map(str::to_string),
            position_seconds: position,
            length_seconds: length,
        };
        if status == "Playing" {
            return Ok(Some(track));
        }
        if status == "Paused" && paused_track.is_none() {
            paused_track = Some(track);
        }
    }
    Ok(paused_track)
}

fn send_music_command(command: &str) -> Result<(), String> {
    let method = match command {
        "playPause" => "PlayPause",
        "next" => "Next",
        "previous" => "Previous",
        _ => return Err("Invalid music command".into()),
    };
    let services = mpris_services();
    let mut target = services.first().cloned();
    for service in services {
        let playback = busctl_properties(
            &service,
            &[
                "Get",
                "ss",
                "org.mpris.MediaPlayer2.Player",
                "PlaybackStatus",
            ],
        )
        .ok()
        .and_then(|value| value.get("data").and_then(Value::as_array).cloned())
        .and_then(|value| value.first().cloned())
        .and_then(|value| {
            busctl_data(&value)
                .and_then(Value::as_str)
                .map(str::to_string)
        });
        if playback.as_deref() == Some("Playing") {
            target = Some(service);
            break;
        }
    }
    let Some(target) = target else {
        return Ok(());
    };
    command_output(
        "busctl",
        &[
            "--user",
            "call",
            &target,
            "/org/mpris/MediaPlayer2",
            "org.mpris.MediaPlayer2.Player",
            method,
        ],
    )?;
    Ok(())
}

fn mpris_services() -> Vec<String> {
    let Ok(output) = command_output("busctl", &["--user", "list", "--acquired", "--json=short"])
    else {
        return Vec::new();
    };
    let Ok(value) = serde_json::from_str::<Value>(&output) else {
        return Vec::new();
    };
    let mut strings = Vec::new();
    collect_strings(&value, &mut strings);
    strings
        .into_iter()
        .filter(|name| name.starts_with("org.mpris.MediaPlayer2."))
        .collect()
}

fn collect_strings(value: &Value, strings: &mut Vec<String>) {
    match value {
        Value::String(value) => strings.push(value.clone()),
        Value::Array(values) => values
            .iter()
            .for_each(|value| collect_strings(value, strings)),
        Value::Object(values) => values
            .values()
            .for_each(|value| collect_strings(value, strings)),
        _ => {}
    }
}

fn busctl_properties(service: &str, arguments: &[&str]) -> Result<Value, String> {
    let mut args = vec![
        "--user",
        "call",
        "--json=short",
        service,
        "/org/mpris/MediaPlayer2",
    ];
    args.extend(["org.freedesktop.DBus.Properties"]);
    args.extend(arguments);
    let output = command_output("busctl", &args)?;
    serde_json::from_str(&output).map_err(|error| format!("Invalid MPRIS response: {error}"))
}

fn property_value<'a>(value: &'a Value, property: &str) -> Option<&'a Value> {
    if let Some(found) = value.get(property) {
        return busctl_data(found);
    }
    match value {
        Value::Array(values) => values
            .iter()
            .find_map(|value| property_value(value, property)),
        Value::Object(values) => values
            .values()
            .find_map(|value| property_value(value, property)),
        _ => None,
    }
}

fn busctl_data(value: &Value) -> Option<&Value> {
    value.get("data").or(Some(value))
}

fn get_desktop_background_data_url() -> Result<Option<String>, String> {
    let Some(path) = get_desktop_background_path() else {
        return Ok(None);
    };
    let bytes = fs::read(&path).map_err(|error| {
        format!(
            "Unable to read desktop background {}: {error}",
            path.display()
        )
    })?;
    let mime = if bytes.starts_with(&[0xff, 0xd8, 0xff]) {
        "image/jpeg"
    } else if bytes.starts_with(&[0x89, b'P', b'N', b'G', 0x0d, 0x0a, 0x1a, 0x0a]) {
        "image/png"
    } else if bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a") {
        "image/gif"
    } else if bytes.starts_with(b"BM") {
        "image/bmp"
    } else if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        "image/webp"
    } else if bytes.starts_with(b"II*\0") || bytes.starts_with(b"MM\0*") {
        "image/tiff"
    } else {
        return Ok(None);
    };
    Ok(Some(format!(
        "data:{mime};base64,{}",
        STANDARD.encode(bytes)
    )))
}

fn get_desktop_background_path() -> Option<PathBuf> {
    for schema in [
        "org.gnome.desktop.background",
        "org.cinnamon.desktop.background",
    ] {
        if let Some(path) = get_gnome_background_path(schema) {
            return Some(path);
        }
    }
    if let Some(path) = get_mate_background_path() {
        return Some(path);
    }
    if let Some(path) = get_xfce_background_path() {
        return Some(path);
    }
    get_kde_background_path()
}

fn get_gnome_background_path(schema: &str) -> Option<PathBuf> {
    let prefer_dark = command_output(
        "gsettings",
        &["get", "org.gnome.desktop.interface", "color-scheme"],
    )
    .map(|value| value.trim().trim_matches('\'') == "prefer-dark")
    .unwrap_or(false);
    let keys = if prefer_dark {
        ["picture-uri-dark", "picture-uri"]
    } else {
        ["picture-uri", "picture-uri-dark"]
    };
    for key in keys {
        let Ok(uri) = command_output("gsettings", &["get", schema, key]) else {
            continue;
        };
        let uri = uri.trim().trim_matches('\'').to_string();
        if uri.is_empty() {
            continue;
        }
        let path = uri
            .strip_prefix("file://")
            .map(percent_decode_uri)
            .unwrap_or(uri);
        let path = PathBuf::from(path);
        if path.is_file() {
            return Some(path);
        }
    }
    None
}

fn get_mate_background_path() -> Option<PathBuf> {
    let output = command_output(
        "gsettings",
        &["get", "org.mate.background", "picture-filename"],
    )
    .ok()?;
    let path = PathBuf::from(output.trim().trim_matches('\''));
    path.is_file().then_some(path)
}

fn get_xfce_background_path() -> Option<PathBuf> {
    let properties = command_output("xfconf-query", &["-c", "xfce4-desktop", "-l"]).ok()?;
    let property_regex = Regex::new(r"/(last-image|image-path)$").unwrap();
    for property in properties
        .lines()
        .map(str::trim)
        .filter(|line| property_regex.is_match(line))
    {
        let Ok(value) = command_output("xfconf-query", &["-c", "xfce4-desktop", "-p", property])
        else {
            continue;
        };
        let path = PathBuf::from(value.trim());
        if path.is_file() {
            return Some(path);
        }
    }
    None
}

fn get_kde_background_path() -> Option<PathBuf> {
    let config = env::var_os("HOME")
        .map(PathBuf::from)?
        .join(".config/plasma-org.kde.shell-appletsrc");
    let contents = fs::read_to_string(config).ok()?;
    let image_regex = Regex::new(r"(?m)^\s*Image=(.+)$").unwrap();
    for capture in image_regex.captures_iter(&contents) {
        let uri = capture.get(1)?.as_str().trim();
        let path = uri
            .strip_prefix("file://")
            .map(percent_decode_uri)
            .unwrap_or(uri.to_string());
        let path = PathBuf::from(path);
        if path.is_file() {
            return Some(path);
        }
    }
    None
}

fn percent_decode_uri(value: &str) -> String {
    let bytes = value.as_bytes();
    let mut decoded = Vec::with_capacity(bytes.len());
    let mut index = 0;
    while index < bytes.len() {
        if bytes[index] == b'%' && index + 2 < bytes.len() {
            if let Ok(hex) = std::str::from_utf8(&bytes[index + 1..index + 3]) {
                if let Ok(byte) = u8::from_str_radix(hex, 16) {
                    decoded.push(byte);
                    index += 3;
                    continue;
                }
            }
        }
        decoded.push(bytes[index]);
        index += 1;
    }
    String::from_utf8_lossy(&decoded).to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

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
}
