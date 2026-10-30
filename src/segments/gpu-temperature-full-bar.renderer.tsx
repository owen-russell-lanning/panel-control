import React from "react";
import { GpuCard } from "react-bootstrap-icons";
import { useDisplaySystemMetrics, useSystemMetrics } from "../store";

export function GpuTemperatureFullBarRenderer(): React.JSX.Element {
  const { gpuTemperatureC } = useSystemMetrics();
  const { gpuTemperatureC: displayTemperature } = useDisplaySystemMetrics();
  const temperature = gpuTemperatureC;
  const fill = temperature === null ? 0 : Math.min(100, temperature);

  return (
    <div
      className="gpu-temperature-full-bar"
      role="progressbar"
      aria-label="GPU temperature"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={temperature === null ? undefined : fill}
      aria-valuetext={
        temperature === null ? "Temperature unavailable" : `${temperature}°C`
      }
    >
      <div
        className="gpu-temperature-full-bar-fill"
        style={{ width: `${fill}%` }}
      />
      <div className="gpu-temperature-full-bar-content">
        <div className="gpu-temperature-full-bar-name-group">
          <GpuCard
            className="gpu-temperature-full-bar-icon"
            aria-hidden="true"
          />
          <span className="gpu-temperature-full-bar-name">
            GPU temperature
          </span>
        </div>
        <span className="gpu-temperature-full-bar-value tabular-nums">
          {displayTemperature === null ? "—" : `${displayTemperature.toFixed(1)}°C`}
        </span>
      </div>
    </div>
  );
}
