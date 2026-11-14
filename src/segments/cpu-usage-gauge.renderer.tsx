import React from "react";
import { ThermometerHalf } from "react-bootstrap-icons";
import { UsageGauge } from "../components/UsageGauge";
import { MetricBar } from "../components/MetricBar";
import { useDisplaySystemMetrics, useSystemMetrics } from "../store";

export function CpuUsageGaugeRenderer(): React.JSX.Element {
  const { cpuUsage, cpuTemperatureC } = useSystemMetrics();
  const {
    cpuUsage: displayCpuUsage,
    cpuSpeedMHz,
    cpuTemperatureC: displayTemperatureC,
  } = useDisplaySystemMetrics();
  const speedGHz =
    cpuSpeedMHz != null ? (cpuSpeedMHz / 1000).toFixed(2) : "—";

  return (
    <div className="cpu-gauge-summary d-flex flex-column gap-2">
      <div className="cpu-gauge-wrap">
        <UsageGauge
          className="cpu-gauge-chart"
          value={cpuUsage}
          displayValue={displayCpuUsage}
          secondaryValue={
            <span className="cpu-gauge-speed text-body">
              {speedGHz} GHz
            </span>
          }
        />
      </div>
      <div className="cpu-gauge-temperature d-flex align-items-center gap-2">
        <ThermometerHalf aria-hidden="true" />
        <span className="text-body-secondary">
          {displayTemperatureC === null
            ? "—"
            : `${displayTemperatureC.toFixed(1)}°C`}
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
    </div>
  );
}
