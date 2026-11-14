import React from "react";
import { ThermometerHalf, Memory } from "react-bootstrap-icons";
import { UsageGauge } from "../components/UsageGauge";
import { MetricBar } from "../components/MetricBar";
import { useDisplaySystemMetrics, useSystemMetrics } from "../store";

export function SystemGaugeRenderer(): React.JSX.Element {
  const { cpuUsage, cpuTemperatureC, memoryUsage } = useSystemMetrics();
  const {
    cpuUsage: displayCpuUsage,
    cpuSpeedMHz,
    cpuTemperatureC: displayTemperatureC,
  } = useDisplaySystemMetrics();
  const speedGHz =
    cpuSpeedMHz != null ? (cpuSpeedMHz / 1000).toFixed(2) : "—";

  return (
    <div className="cpu-gauge-summary d-flex flex-column gap-2">
      <UsageGauge
        className="cpu-gauge-chart"
        value={cpuUsage}
        displayValue={displayCpuUsage}
        secondaryValue={
          <span className="cpu-gauge-speed text-body-secondary small">
            {speedGHz} GHz
          </span>
        }
      />
      <div className="cpu-gauge-temperature d-flex align-items-center gap-1">
        <ThermometerHalf size={12} aria-hidden="true" />
        <span
          className="text-body-secondary small text-end"
          style={{ minWidth: "2.5rem" }}
        >
          {displayTemperatureC === null
            ? "—"
            : `${Math.round(displayTemperatureC)}°C`}
        </span>
        <div className="flex-grow-1">
          <MetricBar
            ariaLabel="CPU temperature"
            unavailableText="Temperature unavailable"
            trackClassName="cpu-temperature-track"
            fillClassName="cpu-temperature-fill"
            value={cpuTemperatureC}
            unit="°C"
          />
        </div>
      </div>
      <div className="cpu-gauge-memory d-flex align-items-center gap-1">
        <Memory size={12} aria-hidden="true" />
        <span
          className="text-body-secondary small text-end"
          style={{ minWidth: "2.5rem" }}
        >
          {Math.round(memoryUsage)}%
        </span>
        <div className="flex-grow-1">
          <MetricBar
            ariaLabel="Memory usage"
            unavailableText="Memory unavailable"
            trackClassName="cpu-usage-track"
            fillClassName="cpu-usage-fill"
            value={memoryUsage}
            unit="%"
          />
        </div>
      </div>
    </div>
  );
}
