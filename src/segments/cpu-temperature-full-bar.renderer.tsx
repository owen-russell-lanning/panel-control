import React from "react";
import { ThermometerHalf } from "react-bootstrap-icons";
import { MetricFullBar } from "../components/MetricBar";
import { useCpuTemperatureMetric } from "./cpu-temperature.widget";

export function CpuTemperatureFullBarRenderer(): React.JSX.Element {
  const { value, displayText } = useCpuTemperatureMetric();

  return (
    <MetricFullBar
      className="cpu-temperature-full-bar"
      ariaLabel="CPU temperature"
      unavailableText="Temperature unavailable"
      value={value}
      unit="°C"
      icon={
        <ThermometerHalf
          className="cpu-temperature-full-bar-icon"
          aria-hidden="true"
        />
      }
      label="CPU temperature"
      valueContent={displayText}
    />
  );
}
