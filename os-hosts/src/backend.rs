use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CpuInfo {
    pub usage: f64,
    #[serde(rename = "speedMHz")]
    pub speed_mhz: f64,
    pub core_usage: Vec<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cpu_temperature_c: Option<f64>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MemoryInfo {
    pub used_bytes: u64,
    pub total_bytes: u64,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SteamGame {
    pub app_id: String,
    pub name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub steam_user_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub steam_user_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub steam_user_avatar: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub icon_data_url: Option<String>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SteamGameInstall {
    pub path: String,
    pub app_id: String,
    pub name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub steam_user_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub steam_user_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub steam_user_avatar: Option<String>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FullscreenApp {
    pub process_id: u32,
    pub process_name: String,
    pub executable_path: String,
    pub window_title: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub steam_app_id: Option<String>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MonitoringHelperStatus {
    pub name: String,
    pub installed: bool,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GpuInfo {
    pub id: String,
    pub label: String,
    pub usage: Option<f64>,
    pub memory_used_bytes: Option<u64>,
    pub memory_total_bytes: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub gpu_temperature_c: Option<f64>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiskInfo {
    pub id: String,
    pub label: String,
    pub used_bytes: Option<u64>,
    pub total_bytes: u64,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MusicTrack {
    pub player: String,
    pub playback_status: String,
    pub title: String,
    pub artist: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub album: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub art_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub position_seconds: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub length_seconds: Option<u64>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioApplication {
    pub id: String,
    pub name: String,
    pub volume: u32,
}

pub trait OsBackend: Send + Sync + 'static {
    fn get_cpu_info(&self) -> Result<CpuInfo, String>;
    fn get_hostname(&self) -> Result<Option<String>, String>;
    fn get_gpus(&self) -> Result<Vec<GpuInfo>, String>;
    fn get_fullscreen_app(&self) -> Result<Option<FullscreenApp>, String>;
    fn get_running_steam_game(&self) -> Result<Option<FullscreenApp>, String>;
    fn get_steam_game_installs(&self, api_key: Option<&str>) -> Result<Vec<SteamGameInstall>, String>;
    fn get_games_with_monitoring_installed(
        &self,
        games: Vec<SteamGame>,
    ) -> Result<Vec<SteamGame>, String>;
    fn get_monitoring_helper_status(&self) -> Result<MonitoringHelperStatus, String>;
    fn set_game_monitoring(&self, game: SteamGame, enabled: bool)
        -> Result<Option<String>, String>;
    fn get_process_memory_bytes(&self) -> Result<u64, String>;
    fn get_memory_info(&self) -> Result<MemoryInfo, String>;
    fn get_disks(&self) -> Result<Vec<DiskInfo>, String>;
    fn get_current_music_track(&self) -> Result<Option<MusicTrack>, String>;
    fn send_music_command(&self, command: &str, player: Option<&str>) -> Result<(), String>;
    fn get_master_volume(&self) -> Result<u32, String>;
    fn set_master_volume(&self, volume_percent: u32) -> Result<u32, String>;
    fn get_audio_applications(&self) -> Result<Vec<AudioApplication>, String>;
    fn set_audio_application_volume(&self, id: &str, volume_percent: u32) -> Result<(), String>;
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cpu_info_uses_the_typescript_speed_field_name() {
        let value = serde_json::to_value(CpuInfo {
            usage: 10.0,
            speed_mhz: 4200.0,
            core_usage: vec![10.0],
            cpu_temperature_c: None,
        })
        .expect("serializable CPU info");
        assert_eq!(value["speedMHz"], 4200.0);
        assert!(value.get("speedMhz").is_none());
    }

    #[test]
    fn steam_install_serializes_for_the_typescript_contract() {
        let value = serde_json::to_value(SteamGameInstall {
            path: "/games/example".into(),
            app_id: "123".into(),
            name: "Example".into(),
            steam_user_id: None,
            steam_user_name: None,
            steam_user_avatar: None,
        })
        .expect("serializable Steam install");
        assert_eq!(value["appId"], "123");
        assert_eq!(value["path"], "/games/example");
    }
}
