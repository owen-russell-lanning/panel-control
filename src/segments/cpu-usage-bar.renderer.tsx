import React from "react";
import { ThermometerHalf } from "react-bootstrap-icons";
import { MetricBar } from "../components/MetricBar";
import { useDisplaySystemMetrics, useSystemMetrics } from "../store";

export function CpuUsageBarRenderer(): React.JSX.Element {
  const { cpuUsage } = useSystemMetrics();
  const {
    cpuUsage: displayCpuUsage,
    cpuSpeedMHz,
    cpuTemperatureC: displayTemperatureC,
  } = useDisplaySystemMetrics();
  const speedGHz =
    cpuSpeedMHz != null ? (cpuSpeedMHz / 1000).toFixed(2) : "—";

  return (
    <div className="cpu-usage-bar d-flex flex-column gap-2">
      <div className="d-flex align-items-center gap-2">
        <span className="fw-medium text-body text-truncate">
          {displayCpuUsage}%
        </span>
        <div className="flex-grow-1">
          <MetricBar
            ariaLabel="CPU usage"
            unavailableText="CPU unavailable"
            trackClassName="cpu-usage-track"
            fillClassName="cpu-usage-fill"
            value={cpuUsage}
            unit="%"
          />
        </div>
      </div>
      <div className="d-flex align-items-center gap-2 text-body-secondary small">
        <ThermometerHalf aria-hidden="true" />
        <span>
          {displayTemperatureC === null
            ? "—"
            : `${displayTemperatureC.toFixed(1)}°C`}
        </span>
        <span>{speedGHz} GHz</span>
      </div>
    </div>
  );
}
