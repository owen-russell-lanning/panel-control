import React from "react";
import { ThermometerHalf } from "react-bootstrap-icons";
import { useDisplaySystemMetrics, useSystemMetrics } from "../store";

export function CpuTemperatureWidget(): React.JSX.Element {
  const { cpuTemperatureC } = useSystemMetrics();
  const { cpuTemperatureC: displayTemperature } = useDisplaySystemMetrics();
  const temperature = cpuTemperatureC;
  const fill = temperature === null ? 0 : Math.min(100, temperature);

  return (
    <div className="cpu-temperature-widget">
      <div className="cpu-temperature-reading">
        <div className="cpu-temperature-title">
          <ThermometerHalf aria-hidden="true" />
          <span>CPU temperature</span>
        </div>
        <span className="cpu-temperature-value tabular-nums">
          {displayTemperature === null ? "—" : `${displayTemperature.toFixed(1)}°C`}
        </span>
      </div>
      <div
        className="cpu-temperature-track"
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
          className="cpu-temperature-fill"
          style={{ width: `${fill}%` }}
        />
      </div>
    </div>
  );
}
