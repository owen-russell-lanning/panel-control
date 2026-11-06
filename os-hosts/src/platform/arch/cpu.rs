use regex::Regex;
use std::{collections::HashMap, fs, path::Path};

#[derive(Clone, Copy, Default)]
pub(super) struct CpuTimes {
    pub(super) idle: u64,
    pub(super) total: u64,
}

pub(super) fn read_cpu_times() -> Result<HashMap<String, CpuTimes>, String> {
    let stat = fs::read_to_string("/proc/stat")
        .map_err(|error| format!("Unable to read /proc/stat: {error}"))?;
    let mut times = HashMap::new();
    for line in stat.lines() {
        let mut fields = line.split_whitespace();
        let Some(name) = fields.next().filter(|name| name.starts_with("cpu")) else {
            continue;
        };
        let values: Vec<u64> = fields.filter_map(|value| value.parse().ok()).collect();
        if values.len() < 4 {
            continue;
        }
        let idle = values[3].saturating_add(values.get(4).copied().unwrap_or(0));
        let total = values.iter().copied().sum();
        times.insert(name.to_string(), CpuTimes { idle, total });
    }
    Ok(times)
}

pub(super) fn cpu_usage(previous: Option<&CpuTimes>, current: Option<&CpuTimes>) -> f64 {
    let (Some(previous), Some(current)) = (previous, current) else {
        return 0.0;
    };
    let total_delta = current.total.saturating_sub(previous.total);
    if total_delta == 0 {
        return 0.0;
    }
    let idle_delta = current.idle.saturating_sub(previous.idle);
    (100.0 * (1.0 - idle_delta as f64 / total_delta as f64)).clamp(0.0, 100.0)
}

pub(super) fn read_text(path: impl AsRef<Path>) -> Option<String> {
    fs::read_to_string(path)
        .ok()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
}

pub(super) fn read_temperature(path: impl AsRef<Path>) -> Option<f64> {
    read_text(path)
        .and_then(|value| value.parse::<f64>().ok())
        .map(|value| value / 1000.0)
        .filter(|value| value.is_finite() && (0.0..=150.0).contains(value))
}

pub(super) fn collect_sensor_temperatures(path: &Path, temperatures: &mut Vec<f64>) {
    let Ok(files) = fs::read_dir(path) else {
        return;
    };
    for file in files.flatten() {
        if Regex::new(r"^temp\d+_input$")
            .unwrap()
            .is_match(&file.file_name().to_string_lossy())
        {
            if let Some(value) = read_temperature(file.path()) {
                temperatures.push(value);
            }
        }
    }
}

pub(super) fn meminfo_value(contents: &str, key: &str) -> Option<u64> {
    contents.lines().find_map(|line| {
        let (name, value) = line.split_once(':')?;
        (name == key).then(|| value.split_whitespace().next()?.parse().ok())?
    })
}
