mod api;
mod backend;
mod platform;

use backend::OsBackend;
use std::{env, net::SocketAddr, sync::Arc};
use tracing::{info, warn};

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

    let app = api::router(backend);
    let listener = tokio::net::TcpListener::bind(bind_address).await?;
    info!("OS host listening on {}", listener.local_addr()?);
    axum::serve(listener, app)
        .with_graceful_shutdown(async {
            let _ = tokio::signal::ctrl_c().await;
        })
        .await?;
    Ok(())
}
