use serde_json::Value;
use std::{
    io::Read,
    process::{Command, Stdio},
    thread,
    time::{Duration, Instant},
};

pub(super) fn run_powershell(script: &str, variables: &[(&str, String)]) -> Result<String, String> {
    run_program_with_env(
        "powershell.exe",
        &["-NoProfile", "-NonInteractive", "-Command", script],
        variables,
    )
}

pub(super) fn run_program(
    program: &str,
    args: &[&str],
    variables: &[(&str, String)],
) -> Result<String, String> {
    run_program_with_env(program, args, variables)
}

pub(super) fn run_program_with_env(
    program: &str,
    args: &[&str],
    variables: &[(&str, String)],
) -> Result<String, String> {
    let mut child = Command::new(program)
        .args(args)
        .envs(variables.iter().map(|(key, value)| (*key, value)))
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|error| format!("Unable to start {program}: {error}"))?;
    let mut stdout = child
        .stdout
        .take()
        .ok_or_else(|| format!("{program} stdout was unavailable"))?;
    let mut stderr = child
        .stderr
        .take()
        .ok_or_else(|| format!("{program} stderr was unavailable"))?;
    let stdout_reader = thread::spawn(move || {
        let mut output = Vec::new();
        stdout.read_to_end(&mut output).map(|_| output)
    });
    let stderr_reader = thread::spawn(move || {
        let mut output = Vec::new();
        stderr.read_to_end(&mut output).map(|_| output)
    });
    let deadline = Instant::now() + Duration::from_secs(10);
    let status = loop {
        match child.try_wait() {
            Ok(Some(status)) => break status,
            Ok(None) if Instant::now() < deadline => thread::sleep(Duration::from_millis(20)),
            Ok(None) => {
                child
                    .kill()
                    .map_err(|error| format!("Unable to stop {program}: {error}"))?;
                let _ = child.wait();
                return Err(format!("{program} timed out"));
            }
            Err(error) => return Err(format!("Unable to wait for {program}: {error}")),
        }
    };
    let stdout = stdout_reader
        .join()
        .map_err(|_| format!("{program} stdout reader failed"))?
        .map_err(|error| format!("Unable to read {program} output: {error}"))?;
    let stderr = stderr_reader
        .join()
        .map_err(|_| format!("{program} stderr reader failed"))?
        .map_err(|error| format!("Unable to read {program} error output: {error}"))?;
    if !status.success() {
        return Err(format!(
            "{program} exited with {status}: {}",
            String::from_utf8_lossy(&stderr).trim()
        ));
    }
    Ok(String::from_utf8_lossy(&stdout).to_string())
}

pub(super) fn parse_json<T: serde::de::DeserializeOwned>(output: &str) -> Result<T, String> {
    serde_json::from_str(output.trim())
        .map_err(|error| format!("Unable to parse command output: {error}"))
}

pub(super) fn parse_optional_json(output: &str) -> Result<Option<Value>, String> {
    let output = output.trim();
    if output.is_empty() {
        Ok(None)
    } else {
        parse_json(output).map(Some)
    }
}

pub(super) fn json_number_array(value: &Value) -> Vec<f64> {
    value
        .as_array()
        .map(|values| values.iter().filter_map(Value::as_f64).collect())
        .or_else(|| value.as_f64().map(|value| vec![value]))
        .unwrap_or_default()
}

pub(super) fn json_u64(value: &Value) -> Option<u64> {
    value
        .as_u64()
        .or_else(|| value.as_str().and_then(|text| text.parse().ok()))
}
