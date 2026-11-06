use super::command_output;
use crate::backend::DiskInfo;
use serde_json::Value;
use std::{
    ffi::CString,
    fs,
    os::unix::ffi::OsStrExt,
    path::{Path, PathBuf},
};

pub(super) fn get_disk_info() -> Result<Vec<DiskInfo>, String> {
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

pub(super) fn block_device_usage(device: &Value) -> (u64, bool, bool) {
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

pub(super) fn stat_path_usage(path: &Path) -> Option<(u64, u64)> {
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

pub(super) fn decode_mount_path(path: &str) -> PathBuf {
    PathBuf::from(
        path.replace("\\040", " ")
            .replace("\\011", "\t")
            .replace("\\012", "\n")
            .replace("\\134", "\\"),
    )
}
