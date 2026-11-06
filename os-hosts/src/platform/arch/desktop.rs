use super::command_output;
use base64::{engine::general_purpose::STANDARD, Engine};
use regex::Regex;
use std::{env, fs, path::PathBuf};

pub(super) fn get_desktop_background_path() -> Option<PathBuf> {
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

pub(super) fn percent_decode_uri(value: &str) -> String {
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

pub(super) fn get_gnome_background_path(schema: &str) -> Option<PathBuf> {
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

pub(super) fn get_xfce_background_path() -> Option<PathBuf> {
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

pub(super) fn get_mate_background_path() -> Option<PathBuf> {
    let output = command_output(
        "gsettings",
        &["get", "org.mate.background", "picture-filename"],
    )
    .ok()?;
    let path = PathBuf::from(output.trim().trim_matches('\''));
    path.is_file().then_some(path)
}

pub(super) fn get_kde_background_path() -> Option<PathBuf> {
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

pub(super) fn get_desktop_background_data_url() -> Result<Option<String>, String> {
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
