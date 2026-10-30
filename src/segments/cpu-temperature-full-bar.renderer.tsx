import React from "react";
import { ThermometerHalf } from "react-bootstrap-icons";
import { useDisplaySystemMetrics, useSystemMetrics } from "../store";

export function CpuTemperatureFullBarRenderer(): React.JSX.Element {
  const { cpuTemperatureC } = useSystemMetrics();
  const { cpuTemperatureC: displayTemperature } = useDisplaySystemMetrics();
  const temperature = cpuTemperatureC;
  const fill = temperature === null ? 0 : Math.min(100, temperature);

  return (
    <div
      className="cpu-temperature-full-bar"
      role="progressbar"
      aria-label="CPU temperature"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={temperature === null ? undefined : fill}
      aria-valuetext={
        temperature === null ? "Temperature unavailable" : `${temperature}°C`
      }
    >
      <div
        className="cpu-temperature-full-bar-fill"
        style={{ width: `${fill}%` }}
      />
      <div className="cpu-temperature-full-bar-content">
        <div className="cpu-temperature-full-bar-name-group">
          <ThermometerHalf
            className="cpu-temperature-full-bar-icon"
            aria-hidden="true"
          />
          <span className="cpu-temperature-full-bar-name">
            CPU temperature
          </span>
        </div>
        <span className="cpu-temperature-full-bar-value tabular-nums">
          {displayTemperature === null ? "—" : `${displayTemperature.toFixed(1)}°C`}
        </span>
      </div>
    </div>
  );
}
