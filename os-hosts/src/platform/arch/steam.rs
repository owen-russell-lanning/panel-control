use super::{cpu::read_text, PANEL_CONTROL_OUTPUT_FOLDER};
use crate::backend::SteamGameInstall;
use regex::Regex;
use std::{
    collections::{BTreeMap, BTreeSet, HashMap},
    env, fs,
    path::{Path, PathBuf},
};

#[derive(Clone)]
pub(super) struct VdfToken {
    value: String,
    start: usize,
    end: usize,
    kind: VdfTokenKind,
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum VdfTokenKind {
    Value,
    Open,
    Close,
}

#[derive(Default)]
pub(super) struct VdfNode {
    pub(super) key: String,
    pub(super) value: Option<String>,
    pub(super) value_start: Option<usize>,
    pub(super) value_end: Option<usize>,
    pub(super) close_start: Option<usize>,
    pub(super) children: Vec<VdfNode>,
}

pub(super) fn is_panel_control_managed_command(options: &str) -> bool {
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

pub(super) fn strip_mangohud_prefix(options: &str) -> String {
    Regex::new(r"(?i)^(?:MANGOHUD_CONFIG=\S+\s+)?mangohud\s+%command%(?:\s+|$)")
        .unwrap()
        .replace(options, "")
        .trim_start()
        .to_string()
}

pub(super) fn ensure_steam_is_not_running() -> Result<(), String> {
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

pub(super) fn parse_vdf(contents: &str) -> Result<Vec<VdfNode>, String> {
    let tokens = tokenize_vdf(contents)?;
    let mut index = 0;
    let nodes = parse_vdf_object(&tokens, &mut index, false)?;
    if index != tokens.len() {
        return Err("Unexpected closing token in Steam VDF".into());
    }
    Ok(nodes)
}

pub(super) fn parse_vdf_object(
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

pub(super) fn tokenize_vdf(contents: &str) -> Result<Vec<VdfToken>, String> {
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

pub(super) fn find_vdf_node<'a>(nodes: &'a [VdfNode], keys: &[&str]) -> Option<&'a VdfNode> {
    let (key, remaining) = keys.split_first()?;
    let node = nodes
        .iter()
        .find(|node| node.key.eq_ignore_ascii_case(key))?;
    if remaining.is_empty() {
        Some(node)
    } else {
        find_vdf_node(&node.children, remaining)
    }
}

pub(super) fn find_vdf_node_mut<'a>(
    nodes: &'a mut [VdfNode],
    keys: &[&str],
) -> Option<&'a mut VdfNode> {
    let (key, remaining) = keys.split_first()?;
    let node = nodes
        .iter_mut()
        .find(|node| node.key.eq_ignore_ascii_case(key))?;
    if remaining.is_empty() {
        Some(node)
    } else {
        find_vdf_node_mut(&mut node.children, remaining)
    }
}

pub(super) fn escape_vdf_string(value: &str) -> String {
    format!("\"{}\"", value.replace('\\', "\\\\").replace('"', "\\\""))
}

pub(super) fn insert_launch_options(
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

pub(super) fn get_steam_game_installs() -> Result<Vec<SteamGameInstall>, String> {
    // Collect all valid Steam user IDs from userdata directories
    let user_ids = get_steam_user_ids();

    let library_path_regex = Regex::new(r#""path"\s+"((?:\\.|[^"])*)""#).unwrap();
    let manifest_filename_regex = Regex::new(r"(?i)^appmanifest_(\d+)\.acf$").unwrap();
    let mut installs: Vec<SteamGameInstall> = Vec::new();
    let mut seen: BTreeSet<(String, String)> = BTreeSet::new();

    let home_dirs = collect_home_directories();
    let mut steam_paths: Vec<PathBuf> = Vec::new();
    if let Some(path) = env::var_os("STEAM_DIR") {
        steam_paths.push(PathBuf::from(path));
    }
    for base_home in &home_dirs {
        steam_paths.push(base_home.join(".local/share/Steam"));
        steam_paths.push(base_home.join(".steam/root"));
        steam_paths.push(base_home.join(".steam/steam"));
        steam_paths.push(
            base_home.join(".var/app/com.valvesoftware.Steam/.local/share/Steam"),
        );
    }

    // Cache of SteamID64 -> persona name lookups per Steam installation path
    let mut user_names_cache:
        HashMap<PathBuf, HashMap<String, super::SteamUserInfo>> = HashMap::new();

    for user_id in &user_ids {
        for steam_path in &steam_paths {
            let Ok(_steamapps) = fs::read_dir(&steam_path.join("steamapps")) else {
                continue;
            };

            let user_infos = user_names_cache
                .entry(steam_path.clone())
                .or_insert_with(|| read_steam_user_names(steam_path));
            let user_info = user_infos.get(user_id).cloned();
            let user_name = user_info.as_ref().map(|info| info.name.clone());
            let user_avatar = user_info.as_ref().and_then(|info| info.avatar.clone());

            let mut libs: BTreeMap<PathBuf, ()> = BTreeMap::new();
            if let Ok(contents) =
                fs::read_to_string(&steam_path.join("steamapps").join("libraryfolders.vdf"))
            {
                for capture in library_path_regex.captures_iter(&contents) {
                    if let Some(path) =
                        capture.get(1).map(|s| decode_vdf_value(s.as_str()))
                    {
                        libs.insert(PathBuf::from(path), ());
                    }
                }
            }

            libs.insert(steam_path.join("steamapps"), ());

            for library in libs.into_keys() {
                if let Ok(steam_apps) = fs::read_dir(&library) {
                    for entry in steam_apps.flatten() {
                        let filename = entry.file_name().to_string_lossy().to_string();
                        if !manifest_filename_regex.is_match(&filename) {
                            continue;
                        }

                        let Ok(contents) = fs::read_to_string(&entry.path()) else {
                            continue;
                        };

                        let app_id_str = get_vdf_value(&contents, "appid")
                            .or_else(|| extract_app_id_from_filename(&filename))
                            .unwrap_or_default();
                        if app_id_str.is_empty() {
                            continue;
                        }

                        let name = get_vdf_value(&contents, "name").unwrap_or_default();
                        let install_directory =
                            get_vdf_value(&contents, "installdir").unwrap_or_default();

                        if is_steam_runtime(&name) {
                            continue;
                        }

                        let Some(install_dir_name) =
                            parse_install_directory_from_path(&install_directory)
                        else {
                            continue;
                        };

                        let install_path = library.join("common").join(&install_dir_name);
                        if !install_path.is_dir() {
                            continue;
                        }

                        let has_userdata = steam_path.join("userdata").exists();
                        if !has_userdata {
                            continue;
                        }

                        let resolved_path = match fs::canonicalize(&install_path) {
                            Ok(path) => path,
                            Err(_) => install_path,
                        };

                        let key = (app_id_str.clone(), user_id.clone());
                        if seen.insert(key) {
                            installs.push(SteamGameInstall {
                                path: resolved_path.to_string_lossy().to_string(),
                                app_id: app_id_str,
                                name,
                                steam_user_id: Some(user_id.clone()),
                                steam_user_name: user_name.clone(),
                                steam_user_avatar: user_avatar.clone(),
                            });
                        }
                    }
                }
            }
        }
    }
    Ok(installs)
}

/// Reads Steam user persona names from `config/loginusers.vdf` for a given
/// Steam installation path. Returns a mapping of 32-bit account ID (as a
/// string) to persona name and avatar URL.
fn read_steam_user_names(steam_path: &Path) -> HashMap<String, super::SteamUserInfo> {
    const STEAMID64_OFFSET: i64 = 76561197960265728;

    let path = steam_path.join("config").join("loginusers.vdf");
    let contents = match fs::read_to_string(&path) {
        Ok(contents) => contents,
        Err(_) => return HashMap::new(),
    };

    let root = match parse_vdf(&contents) {
        Ok(root) => root,
        Err(_) => return HashMap::new(),
    };

    let mut users = HashMap::new();

    let Some(loginusers) = root
        .iter()
        .find(|node| node.key.eq_ignore_ascii_case("loginusers"))
    else {
        return users;
    };

    // Steam stores users either under loginusers > users > <steamid64> or
    // directly under loginusers > <steamid64>, depending on the client version.
    let user_nodes: Vec<&VdfNode> = match loginusers
        .children
        .iter()
        .find(|node| node.key.eq_ignore_ascii_case("users"))
    {
        Some(users) => users.children.iter().collect(),
        None => loginusers.children.iter().collect(),
    };

    for user_node in &user_nodes {
        let Ok(steam_id_64) = user_node.key.parse::<i64>() else {
            continue;
        };
        let account_id = steam_id_64 - STEAMID64_OFFSET;
        if account_id <= 0 {
            continue;
        }
        let persona_name = user_node
            .children
            .iter()
            .find(|node| node.key.eq_ignore_ascii_case("PersonaName"))
            .and_then(|node| node.value.as_deref())
            .unwrap_or("");
        let avatar_url = user_node
            .children
            .iter()
            .find(|node| node.key.eq_ignore_ascii_case("AvatarFull"))
            .and_then(|node| node.value.as_deref());
        if !persona_name.is_empty() {
            users.insert(
                account_id.to_string(),
                super::SteamUserInfo {
                    name: persona_name.to_string(),
                    avatar: avatar_url.map(|s| s.to_string()),
                },
            );
        }
    }

    users
}

fn collect_home_directories() -> Vec<PathBuf> {
    let home = env::var_os("HOME").map(PathBuf::from).unwrap_or_else(|| PathBuf::from("/home"));
    vec![home]
}

fn extract_app_id_from_filename(filename: &str) -> Option<String> {
    // Extract app_id from filenames like "Vdf/SteamAppId_1449850/appmanifest_1449850.acf"
    filename.split('/').last()?.split('_').next()?.parse::<i64>().ok().map(|n| n.to_string())
}

fn parse_install_directory_from_path(install_directory: &str) -> Option<String> {
    // Extract the actual directory name from paths like "Vdf/SteamAppId_1449850"
    let parts: Vec<&str> = install_directory.split('/').collect();
    if parts.len() == 2 && parts[1].starts_with("SteamAppId_") {
        Some(parts[1].to_string())
    } else {
        Some(install_directory.to_string())
    }
}

pub(super) fn get_steam_user_ids() -> Vec<String> {
    let home = env::var_os("HOME").map(PathBuf::from).unwrap_or_default();
    let mut steam_paths = BTreeSet::new();
    if let Some(path) = env::var_os("STEAM_DIR") {
        steam_paths.insert(PathBuf::from(path));
    }
    steam_paths.extend([
        home.join(".local/share/Steam"),
        home.join(".steam/root"),
        home.join(".steam/steam"),
        home.join(".var/app/com.valvesoftware.Steam/.local/share/Steam"),
    ]);

    let mut user_ids = BTreeSet::new();
    for steam_path in steam_paths {
        let Ok(entries) = fs::read_dir(steam_path.join("userdata")) else {
            continue;
        };
        for entry in entries.flatten() {
            let user_id = entry.file_name().to_string_lossy().to_string();
            if entry.file_type().map(|kind| kind.is_dir()).unwrap_or(false)
                && !user_id.is_empty()
                && user_id.bytes().all(|byte| byte.is_ascii_digit())
            {
                user_ids.insert(user_id);
            }
        }
    }
    user_ids.into_iter().collect()
}

pub(super) fn steam_app_id_from_environment(environment: &[u8]) -> Option<String> {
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

pub(super) fn game_executable_process_name(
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

pub(super) fn get_vdf_value(contents: &str, key: &str) -> Option<String> {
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
