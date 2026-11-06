use crate::backend::{
    AudioApplication, CpuInfo, DiskInfo, FullscreenApp, GpuInfo, MemoryInfo,
    MonitoringHelperStatus, MusicTrack, OsBackend, SteamGame, SteamGameInstall,
};
use base64::{engine::general_purpose::STANDARD, Engine};
use serde_json::Value;
use std::{
    env, fs,
    path::{Path, PathBuf},
};

mod gpu;
mod process;
mod scripts;
mod steam;

use self::{gpu::*, process::*, scripts::*, steam::*};

pub struct WindowsBackend;

impl OsBackend for WindowsBackend {
    fn get_cpu_info(&self) -> Result<CpuInfo, String> {
        let value: Value = parse_json(&run_powershell(CPU_INFO_SCRIPT, &[])?)?;
        let core_usage = value
            .get("CoreUsage")
            .map(json_number_array)
            .unwrap_or_default();
        Ok(CpuInfo {
            usage: value.get("Usage").and_then(Value::as_f64).unwrap_or(0.0),
            speed_mhz: value.get("SpeedMHz").and_then(Value::as_f64).unwrap_or(0.0),
            core_usage,
        })
    }

    fn get_cpu_temperature_c(&self) -> Result<Option<f64>, String> {
        let output = match run_powershell(CPU_TEMPERATURE_SCRIPT, &[]) {
            Ok(output) => output,
            Err(error) => {
                tracing::debug!("Windows CPU temperature is unavailable: {error}");
                return Ok(None);
            }
        };
        let Some(value) = parse_optional_json(&output)? else {
            return Ok(None);
        };
        Ok(json_number_array(&value)
            .into_iter()
            .filter(|value| (0.0..=150.0).contains(value))
            .reduce(f64::max))
    }

    fn get_gpu_temperature_c(&self) -> Result<Option<f64>, String> {
        let output = match run_program(
            "nvidia-smi",
            &[
                "--query-gpu=temperature.gpu",
                "--format=csv,noheader,nounits",
            ],
            &[],
        ) {
            Ok(output) => output,
            Err(_) => return Ok(None),
        };
        Ok(output
            .lines()
            .filter_map(|line| line.trim().parse::<f64>().ok())
            .filter(|value| (0.0..=150.0).contains(value))
            .reduce(f64::max))
    }

    fn get_gpus(&self) -> Result<Vec<GpuInfo>, String> {
        let output = match run_program(
            "nvidia-smi",
            &[
                "--query-gpu=index,name,utilization.gpu,memory.used,memory.total",
                "--format=csv,noheader,nounits",
            ],
            &[],
        ) {
            Ok(output) => output,
            Err(_) => return Ok(Vec::new()),
        };
        Ok(output.lines().filter_map(parse_nvidia_gpu_line).collect())
    }

    fn get_fullscreen_app(&self) -> Result<Option<FullscreenApp>, String> {
        let output = run_powershell(FULLSCREEN_APP_SCRIPT, &[])?;
        let Some(value) = parse_optional_json(&output)? else {
            return Ok(None);
        };
        let process_id = value
            .get("ProcessId")
            .and_then(Value::as_u64)
            .and_then(|value| u32::try_from(value).ok());
        let process_name = value.get("ProcessName").and_then(Value::as_str);
        let executable_path = value.get("ExecutablePath").and_then(Value::as_str);
        let (Some(process_id), Some(process_name), Some(executable_path)) =
            (process_id, process_name, executable_path)
        else {
            return Ok(None);
        };
        Ok(Some(FullscreenApp {
            process_id,
            process_name: process_name.to_string(),
            executable_path: executable_path.to_string(),
            window_title: value
                .get("WindowTitle")
                .and_then(Value::as_str)
                .unwrap_or_default()
                .to_string(),
            steam_app_id: None,
        }))
    }

    fn get_running_steam_game(&self) -> Result<Option<FullscreenApp>, String> {
        let installs = get_steam_game_installs()?;
        let output = run_powershell(RUNNING_PROCESSES_SCRIPT, &[])?;
        let Some(value) = parse_optional_json(&output)? else {
            return Ok(None);
        };
        let processes = value.as_array().cloned().unwrap_or_else(|| vec![value]);
        for process in processes {
            let Some(executable_path) = process.get("ExecutablePath").and_then(Value::as_str)
            else {
                continue;
            };
            let Some(install) = installs
                .iter()
                .find(|install| path_is_within(executable_path, &install.path))
            else {
                continue;
            };
            let process_id = process
                .get("ProcessId")
                .and_then(Value::as_u64)
                .and_then(|value| u32::try_from(value).ok());
            let process_name = process.get("Name").and_then(Value::as_str);
            let (Some(process_id), Some(process_name)) = (process_id, process_name) else {
                continue;
            };
            return Ok(Some(FullscreenApp {
                process_id,
                process_name: process_name.to_string(),
                executable_path: executable_path.to_string(),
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
        Ok(games)
    }

    fn get_monitoring_helper_status(&self) -> Result<MonitoringHelperStatus, String> {
        let executable =
            env::var("PRESENTMON_PATH").unwrap_or_else(|_| "PresentMon.exe".to_string());
        let installed = if executable.contains('\\') || executable.contains('/') {
            Path::new(&executable).is_file()
        } else {
            env::var_os("PATH")
                .into_iter()
                .flat_map(|paths| env::split_paths(&paths).collect::<Vec<_>>())
                .any(|directory| directory.join(&executable).is_file())
        };
        Ok(MonitoringHelperStatus {
            name: "PresentMon".to_string(),
            installed,
        })
    }

    fn set_game_monitoring(
        &self,
        _game: SteamGame,
        _enabled: bool,
    ) -> Result<Option<String>, String> {
        Ok(None)
    }

    fn get_memory_info(&self) -> Result<MemoryInfo, String> {
        let script = r#"
$memory = Get-CimInstance Win32_OperatingSystem
[PSCustomObject]@{
  TotalBytes = [uint64]$memory.TotalVisibleMemorySize * 1024
  FreeBytes = [uint64]$memory.FreePhysicalMemory * 1024
} | ConvertTo-Json -Compress
"#;
        let value: Value = parse_json(&run_powershell(script, &[])?)?;
        let total_bytes = value.get("TotalBytes").and_then(Value::as_u64).unwrap_or(0);
        let free_bytes = value.get("FreeBytes").and_then(Value::as_u64).unwrap_or(0);
        Ok(MemoryInfo {
            used_bytes: total_bytes.saturating_sub(free_bytes),
            total_bytes,
        })
    }

    fn get_process_memory_bytes(&self) -> Result<u64, String> {
        let script = r#"
(Get-Process -Id $env:PANEL_CONTROL_OS_HOST_PID).WorkingSet64
"#;
        let pid = std::process::id().to_string();
        run_powershell(script, &[("PANEL_CONTROL_OS_HOST_PID", pid)])?
            .trim()
            .parse::<u64>()
            .map_err(|error| format!("Unable to parse process memory usage: {error}"))
    }

    fn get_disks(&self) -> Result<Vec<DiskInfo>, String> {
        let output = run_powershell(DISKS_SCRIPT, &[])?;
        let Some(value) = parse_optional_json(&output)? else {
            return Ok(Vec::new());
        };
        let entries = value.as_array().cloned().unwrap_or_else(|| vec![value]);
        Ok(entries
            .into_iter()
            .filter_map(|entry| {
                let id = entry.get("DeviceID")?.as_str()?.to_string();
                let total_bytes = json_u64(entry.get("Size")?)?;
                let free_bytes = json_u64(entry.get("FreeSpace")?)?;
                (total_bytes > 0).then_some(DiskInfo {
                    label: id.clone(),
                    id,
                    used_bytes: Some(total_bytes.saturating_sub(free_bytes)),
                    total_bytes,
                })
            })
            .collect())
    }

    fn get_current_music_track(&self) -> Result<Option<MusicTrack>, String> {
        Ok(None)
    }

    fn send_music_command(&self, _command: &str) -> Result<(), String> {
        Ok(())
    }

    fn get_master_volume(&self) -> Result<u32, String> {
        let script =
            format!("{CORE_AUDIO_SCRIPT}[math]::Round([PanelCoreAudio]::GetMasterVolume() * 100)");
        run_powershell(&script, &[])?
            .trim()
            .parse::<u32>()
            .map_err(|error| format!("Invalid master volume response: {error}"))
    }

    fn set_master_volume(&self, volume_percent: u32) -> Result<u32, String> {
        if volume_percent > 100 {
            return Err("Volume must be between 0 and 100".into());
        }
        let script = format!(
            "{CORE_AUDIO_SCRIPT}[PanelCoreAudio]::SetMasterVolume([double]$env:PANEL_CONTROL_VOLUME / 100.0)"
        );
        run_powershell(
            &script,
            &[("PANEL_CONTROL_VOLUME", volume_percent.to_string())],
        )?;
        self.get_master_volume()
    }

    fn get_audio_applications(&self) -> Result<Vec<AudioApplication>, String> {
        let script = format!(
            "{CORE_AUDIO_SCRIPT}ConvertTo-Json -InputObject @([PanelCoreAudio]::GetActiveSessions()) -Compress"
        );
        let output = run_powershell(&script, &[])?;
        let Some(value) = parse_optional_json(&output)? else {
            return Ok(Vec::new());
        };
        let sessions = value.as_array().cloned().unwrap_or_else(|| vec![value]);
        let mut applications = std::collections::BTreeMap::<u32, (String, Vec<u32>)>::new();
        for session in sessions {
            let Some(process_id) = session
                .get("ProcessId")
                .and_then(Value::as_u64)
                .and_then(|value| u32::try_from(value).ok())
            else {
                continue;
            };
            let Some(volume) = session
                .get("Volume")
                .and_then(Value::as_u64)
                .and_then(|value| u32::try_from(value).ok())
            else {
                continue;
            };
            let name = session
                .get("Name")
                .and_then(Value::as_str)
                .filter(|name| !name.is_empty())
                .unwrap_or("Application");
            let entry = applications
                .entry(process_id)
                .or_insert_with(|| (name.to_string(), Vec::new()));
            entry.1.push(volume);
        }
        Ok(applications
            .into_iter()
            .filter_map(|(process_id, (name, volumes))| {
                let volume = (!volumes.is_empty())
                    .then(|| volumes.iter().sum::<u32>() / volumes.len() as u32)?;
                Some(AudioApplication {
                    id: format!("pid:{process_id}"),
                    name,
                    volume,
                })
            })
            .collect())
    }

    fn set_audio_application_volume(&self, id: &str, volume_percent: u32) -> Result<(), String> {
        let process_id = id
            .strip_prefix("pid:")
            .and_then(|value| value.parse::<u32>().ok())
            .filter(|value| *value > 0)
            .ok_or_else(|| "Invalid audio application ID".to_string())?;
        if volume_percent > 100 {
            return Err("Volume must be between 0 and 100".into());
        }
        let script = format!(
            "{CORE_AUDIO_SCRIPT}if (-not [PanelCoreAudio]::SetProcessVolume([int]$env:PANEL_CONTROL_PROCESS_ID, [double]$env:PANEL_CONTROL_VOLUME / 100.0)) {{ throw 'Application audio session is no longer active' }}"
        );
        run_powershell(
            &script,
            &[
                ("PANEL_CONTROL_PROCESS_ID", process_id.to_string()),
                ("PANEL_CONTROL_VOLUME", volume_percent.to_string()),
            ],
        )?;
        Ok(())
    }

    fn get_desktop_background_data_url(&self) -> Result<Option<String>, String> {
        let script = r#"
$wallpaper = (Get-ItemProperty -Path 'HKCU:\Control Panel\Desktop' -Name WallPaper -ErrorAction SilentlyContinue).WallPaper
if ($wallpaper -and (Test-Path -LiteralPath $wallpaper)) { (Resolve-Path -LiteralPath $wallpaper).Path }
"#;
        let output = run_powershell(script, &[])?;
        let wallpaper_path = (!output.trim().is_empty())
            .then(|| PathBuf::from(output.trim()))
            .filter(|path| path.is_file())
            .or_else(|| {
                env::var_os("APPDATA")
                    .map(PathBuf::from)
                    .map(|app_data| {
                        app_data
                            .join("Microsoft")
                            .join("Windows")
                            .join("Themes")
                            .join("TranscodedWallpaper")
                    })
                    .filter(|path| path.is_file())
            });
        let Some(wallpaper_path) = wallpaper_path else {
            return Ok(None);
        };
        if !wallpaper_path.is_file() {
            return Ok(None);
        }
        let image = fs::read(&wallpaper_path)
            .map_err(|error| format!("Unable to read wallpaper: {error}"))?;
        let mime = match wallpaper_path
            .extension()
            .and_then(|value| value.to_str())
            .unwrap_or_default()
            .to_ascii_lowercase()
            .as_str()
        {
            "png" => "image/png",
            "gif" => "image/gif",
            "bmp" => "image/bmp",
            "webp" => "image/webp",
            _ => "image/jpeg",
        };
        Ok(Some(format!(
            "data:{mime};base64,{}",
            STANDARD.encode(image)
        )))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn game_path_match_is_case_insensitive_and_requires_directory_boundary() {
        assert!(path_is_within(
            r"C:\SteamLibrary\steamapps\common\Game\game.exe",
            r"c:\steamlibrary\steamapps\common\game"
        ));
        assert!(!path_is_within(
            r"C:\SteamLibrary\steamapps\common\GameTwo\game.exe",
            r"C:\SteamLibrary\steamapps\common\Game"
        ));
    }

    #[test]
    fn nvidia_gpu_fields_are_parsed_into_api_shape() {
        let gpu = parse_nvidia_gpu_line("0, Example GPU, 75, 1024, 8192").expect("valid GPU line");
        assert_eq!(gpu.id, "0");
        assert_eq!(gpu.label, "Example GPU");
        assert_eq!(gpu.usage, Some(75.0));
        assert_eq!(gpu.memory_used_bytes, Some(1024 * 1024 * 1024));
        assert_eq!(gpu.memory_total_bytes, 8192 * 1024 * 1024);
    }
}
