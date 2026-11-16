import React from "react";
import { ThermometerHalf } from "react-bootstrap-icons";
import { MetricBar } from "../components/MetricBar";
import { useDisplaySystemMetrics, useSystemMetrics } from "../store";

export function useCpuTemperatureMetric(): {
  value: number | null;
  displayText: string;
} {
  const { cpuTemperatureC } = useSystemMetrics();
  const { cpuTemperatureC: displayTemperature } = useDisplaySystemMetrics();
  return {
    value: cpuTemperatureC,
    displayText:
      displayTemperature === null
        ? "—"
        : `${displayTemperature.toFixed(1)}°C`,
  };
}

export function CpuTemperatureWidget(): React.JSX.Element {
  const { value, displayText } = useCpuTemperatureMetric();

  return (
    <div className="cpu-temperature-widget">
      <div className="cpu-temperature-reading">
        <div className="cpu-temperature-title">
          <ThermometerHalf aria-hidden="true" />
          <span>CPU temperature</span>
        </div>
        <span className="cpu-temperature-value tabular-nums">{displayText}</span>
      </div>
      <MetricBar
        ariaLabel="CPU temperature"
        unavailableText="Temperature unavailable"
        trackClassName="cpu-temperature-track"
        fillClassName="cpu-temperature-fill"
        value={value}
        unit="°C"
      />
    </div>
  );
}
