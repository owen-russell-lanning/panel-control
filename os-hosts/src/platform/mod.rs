#[cfg(target_os = "linux")]
pub mod arch;

#[cfg(target_os = "windows")]
pub mod windows;
