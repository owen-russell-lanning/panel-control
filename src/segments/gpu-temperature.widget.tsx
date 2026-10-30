import React from "react";
import { GpuCard } from "react-bootstrap-icons";
import { useDisplaySystemMetrics, useSystemMetrics } from "../store";

export function GpuTemperatureWidget(): React.JSX.Element {
  const { gpuTemperatureC } = useSystemMetrics();
  const { gpuTemperatureC: displayTemperature } = useDisplaySystemMetrics();
  const temperature = gpuTemperatureC;
  const fill = temperature === null ? 0 : Math.min(100, temperature);

  return (
    <div className="gpu-temperature-widget">
      <div className="gpu-temperature-reading">
        <div className="gpu-temperature-title">
          <GpuCard aria-hidden="true" />
          <span>GPU temperature</span>
        </div>
        <span className="gpu-temperature-value tabular-nums">
          {displayTemperature === null ? "—" : `${displayTemperature.toFixed(1)}°C`}
        </span>
      </div>
      <div
        className="gpu-temperature-track"
        role="progressbar"
        aria-label="GPU temperature"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={temperature === null ? undefined : fill}
        aria-valuetext={
          temperature === null ? "Temperature unavailable" : `${temperature}°C`
        }
      >
        <div className="gpu-temperature-fill" style={{ width: `${fill}%` }} />
      </div>
    </div>
  );
}
