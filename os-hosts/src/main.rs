mod backend;
mod platform;

use axum::{
    extract::{DefaultBodyLimit, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    routing::{get, post, put},
    Json, Router,
};
use backend::{OsBackend, SteamGame};
use serde::{Deserialize, Serialize};
use std::{env, net::SocketAddr, sync::Arc};
use tracing::{info, warn};

struct HostState {
    backend: Arc<dyn OsBackend>,
}

#[derive(Serialize)]
struct ErrorResponse {
    error: String,
}

struct ApiError {
    status: StatusCode,
    message: String,
}

impl ApiError {
    fn bad_request(message: impl Into<String>) -> Self {
        Self {
            status: StatusCode::BAD_REQUEST,
            message: message.into(),
        }
    }

    fn backend(message: String) -> Self {
        Self {
            status: StatusCode::INTERNAL_SERVER_ERROR,
            message,
        }
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        (
            self.status,
            Json(ErrorResponse {
                error: self.message,
            }),
        )
            .into_response()
    }
}

async fn call_backend<T, F>(state: Arc<HostState>, operation: F) -> Result<T, ApiError>
where
    T: Send + 'static,
    F: FnOnce(Arc<dyn OsBackend>) -> Result<T, String> + Send + 'static,
{
    tokio::task::spawn_blocking(move || operation(Arc::clone(&state.backend)))
        .await
        .map_err(|error| ApiError::backend(format!("OS backend task failed: {error}")))?
        .map_err(ApiError::backend)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct GamesRequest {
    games: Vec<SteamGame>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
#[serde(deny_unknown_fields)]
struct GameMonitoringRequest {
    game: SteamGame,
    enabled: bool,
}

#[derive(Deserialize)]
struct MusicCommandRequest {
    command: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct MasterVolumeRequest {
    volume_percent: f64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ApplicationVolumeRequest {
    id: String,
    volume_percent: f64,
}

fn validate_percent(value: f64) -> Result<u32, ApiError> {
    if !value.is_finite() || !(0.0..=100.0).contains(&value) {
        return Err(ApiError::bad_request(
            "Volume must be a number between 0 and 100",
        ));
    }
    Ok(value.round() as u32)
}

fn validate_game(game: &SteamGame) -> Result<(), ApiError> {
    if game.app_id.is_empty()
        || game.app_id.len() > 20
        || !game.app_id.bytes().all(|byte| byte.is_ascii_digit())
        || game.name.trim().is_empty()
        || game.name.len() > 512
    {
        return Err(ApiError::bad_request("Invalid Steam game"));
    }
    Ok(())
}

async fn get_cpu(State(state): State<Arc<HostState>>) -> Result<Json<backend::CpuInfo>, ApiError> {
    call_backend(state, |backend| backend.get_cpu_info())
        .await
        .map(Json)
}

async fn get_cpu_temperature(
    State(state): State<Arc<HostState>>,
) -> Result<Json<Option<f64>>, ApiError> {
    call_backend(state, |backend| backend.get_cpu_temperature_c())
        .await
        .map(Json)
}

async fn get_gpu_temperature(
    State(state): State<Arc<HostState>>,
) -> Result<Json<Option<f64>>, ApiError> {
    call_backend(state, |backend| backend.get_gpu_temperature_c())
        .await
        .map(Json)
}

async fn get_gpus(
    State(state): State<Arc<HostState>>,
) -> Result<Json<Vec<backend::GpuInfo>>, ApiError> {
    call_backend(state, |backend| backend.get_gpus())
        .await
        .map(Json)
}

async fn get_fullscreen_app(
    State(state): State<Arc<HostState>>,
) -> Result<Json<Option<backend::FullscreenApp>>, ApiError> {
    call_backend(state, |backend| backend.get_fullscreen_app())
        .await
        .map(Json)
}

async fn get_running_steam_game(
    State(state): State<Arc<HostState>>,
) -> Result<Json<Option<backend::FullscreenApp>>, ApiError> {
    call_backend(state, |backend| backend.get_running_steam_game())
        .await
        .map(Json)
}

async fn get_steam_game_installs(
    State(state): State<Arc<HostState>>,
) -> Result<Json<Vec<backend::SteamGameInstall>>, ApiError> {
    call_backend(state, |backend| backend.get_steam_game_installs())
        .await
        .map(Json)
}

async fn get_games_with_monitoring_installed(
    State(state): State<Arc<HostState>>,
    Json(request): Json<GamesRequest>,
) -> Result<Json<Vec<SteamGame>>, ApiError> {
    for game in &request.games {
        validate_game(game)?;
    }
    call_backend(state, move |backend| {
        backend.get_games_with_monitoring_installed(request.games)
    })
    .await
    .map(Json)
}

async fn get_monitoring_helper_status(
    State(state): State<Arc<HostState>>,
) -> Result<Json<backend::MonitoringHelperStatus>, ApiError> {
    call_backend(state, |backend| backend.get_monitoring_helper_status())
        .await
        .map(Json)
}

async fn set_game_monitoring(
    State(state): State<Arc<HostState>>,
    Json(request): Json<GameMonitoringRequest>,
) -> Result<Json<Option<String>>, ApiError> {
    validate_game(&request.game)?;
    call_backend(state, move |backend| {
        backend.set_game_monitoring(request.game, request.enabled)
    })
    .await
    .map(Json)
}

async fn get_memory(
    State(state): State<Arc<HostState>>,
) -> Result<Json<backend::MemoryInfo>, ApiError> {
    call_backend(state, |backend| backend.get_memory_info())
        .await
        .map(Json)
}

async fn get_disks(
    State(state): State<Arc<HostState>>,
) -> Result<Json<Vec<backend::DiskInfo>>, ApiError> {
    call_backend(state, |backend| backend.get_disks())
        .await
        .map(Json)
}

async fn get_current_music_track(
    State(state): State<Arc<HostState>>,
) -> Result<Json<Option<backend::MusicTrack>>, ApiError> {
    call_backend(state, |backend| backend.get_current_music_track())
        .await
        .map(Json)
}

async fn send_music_command(
    State(state): State<Arc<HostState>>,
    Json(request): Json<MusicCommandRequest>,
) -> Result<StatusCode, ApiError> {
    if !["playPause", "next", "previous"].contains(&request.command.as_str()) {
        return Err(ApiError::bad_request("Invalid music command"));
    }
    call_backend(state, move |backend| {
        backend.send_music_command(&request.command)
    })
    .await?;
    Ok(StatusCode::NO_CONTENT)
}

async fn get_master_volume(State(state): State<Arc<HostState>>) -> Result<Json<u32>, ApiError> {
    call_backend(state, |backend| backend.get_master_volume())
        .await
        .map(Json)
}

async fn set_master_volume(
    State(state): State<Arc<HostState>>,
    Json(request): Json<MasterVolumeRequest>,
) -> Result<Json<u32>, ApiError> {
    let volume = validate_percent(request.volume_percent)?;
    call_backend(state, move |backend| backend.set_master_volume(volume))
        .await
        .map(Json)
}

async fn get_audio_applications(
    State(state): State<Arc<HostState>>,
) -> Result<Json<Vec<backend::AudioApplication>>, ApiError> {
    call_backend(state, |backend| backend.get_audio_applications())
        .await
        .map(Json)
}

async fn set_audio_application_volume(
    State(state): State<Arc<HostState>>,
    Json(request): Json<ApplicationVolumeRequest>,
) -> Result<StatusCode, ApiError> {
    let volume = validate_percent(request.volume_percent)?;
    if request.id.len() > 1024 {
        return Err(ApiError::bad_request("Invalid audio application"));
    }
    call_backend(state, move |backend| {
        backend.set_audio_application_volume(&request.id, volume)
    })
    .await?;
    Ok(StatusCode::NO_CONTENT)
}

async fn get_desktop_background(
    State(state): State<Arc<HostState>>,
) -> Result<Json<Option<String>>, ApiError> {
    call_backend(state, |backend| backend.get_desktop_background_data_url())
        .await
        .map(Json)
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt()
        .with_env_filter(
            env::var("RUST_LOG").unwrap_or_else(|_| "panel_control_os_host=info".into()),
        )
        .init();

    let bind_address: SocketAddr = env::var("PANEL_CONTROL_OS_HOST_BIND")
        .unwrap_or_else(|_| "127.0.0.1:41837".into())
        .parse()?;
    if !bind_address.ip().is_loopback() {
        warn!(
            "The OS host is bound to {bind_address}; plain HTTP is only suitable for a trusted private network"
        );
    }

    #[cfg(target_os = "linux")]
    let backend: Arc<dyn OsBackend> = Arc::new(platform::arch::ArchBackend::new());
    #[cfg(target_os = "windows")]
    let backend: Arc<dyn OsBackend> = Arc::new(platform::windows::WindowsBackend);
    #[cfg(not(any(target_os = "linux", target_os = "windows")))]
    return Err("No OS backend is implemented for this platform".into());
    let state = Arc::new(HostState { backend });
    let app = Router::new()
        .route("/v1/cpu", get(get_cpu))
        .route("/v1/cpu/temperature", get(get_cpu_temperature))
        .route("/v1/gpu/temperature", get(get_gpu_temperature))
        .route("/v1/gpus", get(get_gpus))
        .route("/v1/fullscreen-app", get(get_fullscreen_app))
        .route("/v1/games/running", get(get_running_steam_game))
        .route("/v1/games/installed", get(get_steam_game_installs))
        .route(
            "/v1/games/monitoring-installed",
            post(get_games_with_monitoring_installed),
        )
        .route("/v1/monitoring-helper", get(get_monitoring_helper_status))
        .route("/v1/game-monitoring", post(set_game_monitoring))
        .route("/v1/memory", get(get_memory))
        .route("/v1/disks", get(get_disks))
        .route("/v1/music/current", get(get_current_music_track))
        .route("/v1/music/command", post(send_music_command))
        .route(
            "/v1/volume/master",
            get(get_master_volume).put(set_master_volume),
        )
        .route("/v1/audio/applications", get(get_audio_applications))
        .route(
            "/v1/audio/applications/volume",
            put(set_audio_application_volume),
        )
        .route("/v1/desktop/background", get(get_desktop_background))
        .layer(DefaultBodyLimit::max(64 * 1024))
        .with_state(state);

    let listener = tokio::net::TcpListener::bind(bind_address).await?;
    info!("OS host listening on {}", listener.local_addr()?);
    axum::serve(listener, app)
        .with_graceful_shutdown(async {
            let _ = tokio::signal::ctrl_c().await;
        })
        .await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::GameMonitoringRequest;

    #[test]
    fn game_monitoring_rejects_client_supplied_launch_options() {
        let request = serde_json::json!({
            "game": { "appId": "123", "name": "Example" },
            "enabled": false,
            "restoreOptions": "custom command"
        });
        assert!(serde_json::from_value::<GameMonitoringRequest>(request).is_err());
    }
}
