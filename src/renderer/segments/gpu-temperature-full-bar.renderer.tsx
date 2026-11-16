import React from "react";
import { GpuCard } from "react-bootstrap-icons";
import { MetricFullBar } from "../components/MetricBar";
import { useGpuTemperatureMetric } from "./gpu-temperature.widget";

export function GpuTemperatureFullBarRenderer(): React.JSX.Element {
  const { value, displayText } = useGpuTemperatureMetric();

  return (
    <MetricFullBar
      className="gpu-temperature-full-bar"
      ariaLabel="GPU temperature"
      unavailableText="Temperature unavailable"
      value={value}
      unit="°C"
      icon={
        <GpuCard
          className="gpu-temperature-full-bar-icon"
          aria-hidden="true"
        />
      }
      label="GPU temperature"
      valueContent={displayText}
    />
  );
}
