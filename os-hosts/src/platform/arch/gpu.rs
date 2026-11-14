use super::command_output;
use regex::Regex;
use std::collections::HashMap;

pub(super) struct LspciEntry {
    pub name: String,
    pub subsystem: Option<String>,
}

pub(super) fn lspci_entries() -> HashMap<String, LspciEntry> {
    let Ok(output) = command_output("lspci", &["-k", "-D"]) else {
        return HashMap::new();
    };
    let device_regex = Regex::new(
        r"^([0-9a-f]{4}:[0-9a-f]{2}:[0-9a-f]{2}\.[0-7])\s+[^:]+:\s+(.+?)(?:\s+\(rev [^)]+\))?$",
    )
    .unwrap();
    let mut entries = HashMap::new();
    let mut current_address: Option<String> = None;
    let mut current_name: Option<String> = None;
    let mut current_subsystem: Option<String> = None;

    fn save_entry(
        entries: &mut HashMap<String, LspciEntry>,
        address: Option<String>,
        name: Option<String>,
        subsystem: Option<String>,
    ) {
        if let (Some(address), Some(name)) = (address, name) {
            entries.insert(
                address,
                LspciEntry {
                    name,
                    subsystem,
                },
            );
        }
    }

    for line in output.lines() {
        if line.trim().is_empty() {
            save_entry(
                &mut entries,
                current_address.take(),
                current_name.take(),
                current_subsystem.take(),
            );
            continue;
        }
        if let Some(captures) = device_regex.captures(line) {
            save_entry(
                &mut entries,
                current_address.take(),
                current_name.take(),
                current_subsystem.take(),
            );
            current_address = Some(captures.get(1).unwrap().as_str().to_lowercase());
            current_name = Some(captures.get(2).unwrap().as_str().to_string());
            current_subsystem = None;
        } else if let Some(subsystem) = line.strip_prefix("\tSubsystem:") {
            current_subsystem = Some(subsystem.trim().to_string());
        }
    }
    save_entry(
        &mut entries,
        current_address.take(),
        current_name.take(),
        current_subsystem.take(),
    );
    entries
}

/// Extracts a specific GPU marketing model from a lspci Subsystem string.
///
/// Subsystem strings look like:
///   "Tul Corporation / PowerColor Radeon RX 9070 XT 16GB"
///   "ASUSTeK Computer Inc. Device 8877"
///
/// Returns the model portion (e.g. "Radeon RX 9070 XT") when a recognizable
/// GPU marketing name is present, otherwise None.
pub(super) fn subsystem_model(subsystem: &str) -> Option<String> {
    let model_part = subsystem.split(" / ").last().unwrap_or(subsystem);
    let cleaned = model_part
        .replace(
            Regex::new(
                r"(?i)^(?:PowerColor|Sapphire|XFX|ASUS|MSI|Gigabyte|EVGA|Zotac|Palit|Gainward|Inno3D|Colorful|PNY|Leadtek|Tul Corporation|AMD|NVIDIA)\s+",
            )
            .unwrap()
            .as_str(),
            "",
        )
        .trim()
        .to_string();
    let cleaned = Regex::new(r"\s+\d+GB\s*$")
        .unwrap()
        .replace_all(&cleaned, "")
        .to_string();
    let cleaned = cleaned.trim().to_string();
    if cleaned.is_empty() || cleaned.to_lowercase().contains("device ") {
        None
    } else {
        Some(cleaned)
    }
}
