pub(super) fn get_steam_game_installs() -> Result<Vec<SteamGameInstall>, String> {
    let roots = run_powershell(STEAM_ROOTS_SCRIPT, &[])?;
    let mut libraries = Vec::new();
    for root in roots.lines().map(str::trim).filter(|path| !path.is_empty()) {
        let root = PathBuf::from(root);
        libraries.push(root.clone());
        let library_file = root.join("steamapps").join("libraryfolders.vdf");
        let Ok(contents) = fs::read_to_string(library_file) else {
            continue;
        };
        let expression = Regex::new(r#""path"\s+"((?:\\.|[^"])*)""#).unwrap();
        libraries.extend(
            expression
                .captures_iter(&contents)
                .filter_map(|capture| capture.get(1))
                .map(|value| PathBuf::from(decode_vdf_value(value.as_str()))),
        );
    }
    libraries.sort();
    libraries.dedup();
    let manifest_filename = Regex::new(r"(?i)^appmanifest_(\d+)\.acf$").unwrap();
    let mut installs = Vec::new();
    for library in libraries {
        let steam_apps = library.join("steamapps");
        let Ok(entries) = fs::read_dir(&steam_apps) else {
            continue;
        };
        for entry in entries.flatten() {
            let filename = entry.file_name().to_string_lossy().to_string();
            let Some(app_id) = manifest_filename
                .captures(&filename)
                .and_then(|capture| capture.get(1))
                .map(|value| value.as_str().to_string())
            else {
                continue;
            };
            let Ok(contents) = fs::read_to_string(entry.path()) else {
                continue;
            };
            let app_id = vdf_value(&contents, "appid").unwrap_or(app_id);
            let Some(name) = vdf_value(&contents, "name") else {
                continue;
            };
            if is_steam_runtime(&name) {
                continue;
            }
            let Some(install_directory) = vdf_value(&contents, "installdir") else {
                continue;
            };
            let install_path = steam_apps.join("common").join(install_directory);
            if !install_path.is_dir() {
                continue;
            }
            let path = fs::canonicalize(&install_path).unwrap_or(install_path);
            installs.push(SteamGameInstall {
                path: path.to_string_lossy().to_string(),
                app_id,
                name,
                steam_user_id: None,
            });
        }
    }
    installs.sort_by(|left, right| left.app_id.cmp(&right.app_id));
    installs.dedup_by(|left, right| left.app_id == right.app_id);
    Ok(installs)
}

pub(super) fn vdf_value(contents: &str, key: &str) -> Option<String> {
    let expression =
        Regex::new(&format!(r#""{}"\s+"((?:\\.|[^"])*)""#, regex::escape(key))).ok()?;
    expression
        .captures(contents)
        .and_then(|capture| capture.get(1))
        .map(|value| decode_vdf_value(value.as_str()))
}

pub(super) fn decode_vdf_value(value: &str) -> String {
    value.replace("\\\"", "\"").replace("\\\\", "\\")
}

pub(super) fn is_steam_runtime(name: &str) -> bool {
    Regex::new(r"(?i)^(steam linux runtime|proton(?:\s|$)|steamworks common redistributables)")
        .unwrap()
        .is_match(name)
}

pub(super) fn path_is_within(candidate: &str, root: &str) -> bool {
    let candidate = candidate.replace('/', "\\").to_ascii_lowercase();
    let root = root
        .replace('/', "\\")
        .trim_end_matches('\\')
        .to_ascii_lowercase();
    candidate
        .strip_prefix(&root)
        .map(|relative| relative.starts_with('\\') && relative.len() > 1)
        .unwrap_or(false)
}

use super::{run_powershell, STEAM_ROOTS_SCRIPT};
use crate::backend::SteamGameInstall;
use regex::Regex;
use std::{fs, path::PathBuf};
