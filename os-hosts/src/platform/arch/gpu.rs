use super::command_output;
use regex::Regex;
use std::collections::HashMap;

pub(super) fn lspci_names() -> HashMap<String, String> {
    let Ok(output) = command_output("lspci", &["-D"]) else {
        return HashMap::new();
    };
    let regex = Regex::new(
        r"(?i)^([0-9a-f]{4}:[0-9a-f]{2}:[0-9a-f]{2}\.[0-7])\s+[^:]+:\s+(.+?)(?:\s+\(rev [^)]+\))?$",
    )
    .unwrap();
    output
        .lines()
        .filter_map(|line| {
            let capture = regex.captures(line)?;
            let address = capture.get(1)?.as_str().to_lowercase();
            let name = capture
                .get(2)?
                .as_str()
                .replace(
                    Regex::new(r"(?i)^(?:Advanced Micro Devices, Inc\. \[AMD/ATI\]|NVIDIA Corporation|Intel Corporation)\s+")
                        .unwrap()
                        .as_str(),
                    "",
                );
            Some((address, name))
        })
        .collect()
}
