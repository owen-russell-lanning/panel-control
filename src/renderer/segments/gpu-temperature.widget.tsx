import React from "react";
import { GpuCard } from "react-bootstrap-icons";
import { MetricBar } from "../components/MetricBar";
import { useDisplaySystemMetrics, useSystemMetrics } from "../store";

export function useGpuTemperatureMetric(): {
  value: number | null;
  displayText: string;
} {
  const { gpuTemperatureC } = useSystemMetrics();
  const { gpuTemperatureC: displayTemperature } = useDisplaySystemMetrics();
  return {
    value: gpuTemperatureC,
    displayText:
      displayTemperature === null
        ? "—"
        : `${displayTemperature.toFixed(1)}°C`,
  };
}

export function GpuTemperatureWidget(): React.JSX.Element {
  const { value, displayText } = useGpuTemperatureMetric();

  return (
    <div className="gpu-temperature-widget">
      <div className="gpu-temperature-reading">
        <div className="gpu-temperature-title">
          <GpuCard aria-hidden="true" />
          <span>GPU temperature</span>
        </div>
        <span className="gpu-temperature-value tabular-nums">{displayText}</span>
      </div>
      <MetricBar
        ariaLabel="GPU temperature"
        unavailableText="Temperature unavailable"
        trackClassName="gpu-temperature-track"
        fillClassName="gpu-temperature-fill"
        value={value}
        unit="°C"
      />
    </div>
  );
}
