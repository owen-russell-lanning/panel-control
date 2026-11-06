use std::{process::Command, time::Duration};
use wait_timeout::ChildExt;

pub(super) fn command_output(program: &str, args: &[&str]) -> Result<String, String> {
    let mut child = Command::new(program)
        .args(args)
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .spawn()
        .map_err(|error| format!("Unable to run {program}: {error}"))?;
    if child
        .wait_timeout(Duration::from_secs(5))
        .map_err(|error| format!("Unable to wait for {program}: {error}"))?
        .is_none()
    {
        child
            .kill()
            .map_err(|error| format!("Unable to stop timed out {program}: {error}"))?;
        let _ = child.wait();
        return Err(format!("{program} timed out"));
    }
    let output = child
        .wait_with_output()
        .map_err(|error| format!("Unable to read {program} output: {error}"))?;
    if !output.status.success() {
        return Err(format!(
            "{program} exited with {}: {}",
            output.status,
            String::from_utf8_lossy(&output.stderr).trim()
        ));
    }
    Ok(String::from_utf8_lossy(&output.stdout).to_string())
}
