pub(super) fn parse_nvidia_gpu_line(line: &str) -> Option<GpuInfo> {
    let mut fields = line.split(',').map(str::trim);
    let id = fields.next()?.to_string();
    let label = fields.next()?.to_string();
    let usage = fields.next()?.parse::<f64>().ok();
    let memory_used_mib = fields.next()?.parse::<u64>().ok();
    let memory_total_mib = fields.next()?.parse::<u64>().ok()?;
    let temperature_c = fields.next()?.parse::<f64>().ok();
    let has_memory = memory_total_mib > 0;
    Some(GpuInfo {
        id,
        label,
        usage: usage.filter(|value| (0.0..=100.0).contains(value)),
        memory_used_bytes: has_memory.then(|| memory_used_mib.unwrap_or_default() * 1024 * 1024),
        memory_total_bytes: memory_total_mib * 1024 * 1024,
        gpu_temperature_c: temperature_c.filter(|value| (0.0..=150.0).contains(value)),
    })
}

use crate::backend::GpuInfo;
