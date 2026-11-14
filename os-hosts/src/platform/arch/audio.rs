use super::command_output;
use crate::backend::{AudioApplication, MusicTrack};
use regex::Regex;
use serde_json::Value;
use std::collections::BTreeMap;

pub(super) fn get_audio_applications() -> Result<Vec<AudioApplication>, String> {
    let output = command_output("pactl", &["list", "sink-inputs"])
        .map_err(|error| format!("Unable to list application audio streams: {error}"))?;
    let id_regex = Regex::new(r"(?m)^Sink Input #(\d+)").unwrap();
    let name_regex = Regex::new(r#"application\.name\s*=\s*("(?:\\.|[^"])*")"#).unwrap();
    let process_regex = Regex::new(r#"application\.process\.id\s*=\s*"?(\d+)"?"#).unwrap();
    let volume_regex = Regex::new(r"(?s)Volume:.*?(\d+(?:\.\d+)?)%").unwrap();
    let mut applications: BTreeMap<String, (String, Vec<u32>, Vec<f64>)> = BTreeMap::new();
    let blocks = output
        .split("Sink Input #")
        .skip(1)
        .map(|block| format!("Sink Input #{block}"));
    for block in blocks {
        let Some(input_id) = id_regex
            .captures(&block)
            .and_then(|capture| capture.get(1))
            .and_then(|value| value.as_str().parse::<u32>().ok())
        else {
            continue;
        };
        let Some(raw_name) = name_regex
            .captures(&block)
            .and_then(|capture| capture.get(1))
        else {
            continue;
        };
        let name: String = serde_json::from_str(raw_name.as_str())
            .unwrap_or_else(|_| raw_name.as_str().trim_matches('"').to_string());
        let Some(volume) = volume_regex
            .captures(&block)
            .and_then(|capture| capture.get(1))
            .and_then(|value| value.as_str().parse::<f64>().ok())
        else {
            continue;
        };
        let process_id = process_regex
            .captures(&block)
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

pub(super) fn set_master_volume(volume_percent: u32) -> Result<u32, String> {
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

pub(super) fn send_music_command(command: &str, player: Option<&str>) -> Result<(), String> {
    let method = match command {
        "playPause" => "PlayPause",
        "next" => "Next",
        "previous" => "Previous",
        _ => return Err("Invalid music command".into()),
    };
    let services = mpris_services();

    let target = match player {
        Some(player) => services
            .iter()
            .find(|service| service_matches_player(service, player))
            .cloned(),
        None => None,
    };

    let target = match target {
        Some(t) => Some(t),
        None => {
            // No specific player (or it wasn't found): prefer the currently
            // playing MPRIS player, falling back to the first available service.
            let mut target = services.first().cloned();
            for service in &services {
                let playback = busctl_properties(
                    service,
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
                    target = Some(service.clone());
                    break;
                }
            }
            target
        }
    };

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

/// Returns true when `service` (a MPRIS bus name such as
/// `org.mpris.MediaPlayer2.spotify`) refers to `player` (the track's player
/// identity, e.g. `spotify` or `Spotify`). Handles installed variants that
/// suffix the service name (e.g. `spotify.snap`, `spotify.flatpak`).
fn service_matches_player(service: &str, player: &str) -> bool {
    let stripped = service.strip_prefix("org.mpris.MediaPlayer2.").unwrap_or(service);
    let p = player.to_ascii_lowercase();
    let s = stripped.to_ascii_lowercase();
    s == p
        || s.starts_with(&format!("{p}."))
        || s.starts_with(&format!("{p}-"))
}

pub(super) fn mpris_services() -> Vec<String> {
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

pub(super) fn property_value<'a>(value: &'a Value, property: &str) -> Option<&'a Value> {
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

pub(super) fn busctl_data(value: &Value) -> Option<&Value> {
    value.get("data").or(Some(value))
}

pub(super) fn get_current_music_track() -> Result<Option<MusicTrack>, String> {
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

pub(super) fn busctl_properties(service: &str, arguments: &[&str]) -> Result<Value, String> {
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

pub(super) fn get_master_volume() -> Result<u32, String> {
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

pub(super) fn set_audio_application_volume(id: &str, volume_percent: u32) -> Result<(), String> {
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

pub(super) fn collect_strings(value: &Value, strings: &mut Vec<String>) {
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
