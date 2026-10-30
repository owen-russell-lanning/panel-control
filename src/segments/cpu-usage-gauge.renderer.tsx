import React from "react";
import { ThermometerHalf } from "react-bootstrap-icons";
import { UsageGauge } from "../components/UsageGauge";
import { useDisplaySystemMetrics, useSystemMetrics } from "../store";

export function CpuUsageGaugeRenderer(): React.JSX.Element {
  const { cpuUsage, cpuTemperatureC } = useSystemMetrics();
  const {
    cpuUsage: displayCpuUsage,
    cpuSpeedMHz,
    cpuTemperatureC: displayTemperatureC,
  } = useDisplaySystemMetrics();
  const temperatureProgress =
    cpuTemperatureC === null
      ? 0
      : Math.max(0, Math.min(100, cpuTemperatureC));

  return (
    <UsageGauge
      className="metric-summary-gauge cpu-summary-gauge"
      value={cpuUsage}
      displayValue={displayCpuUsage}
      secondaryValue={
        <span className="metric-summary-speed text-body">
          {(cpuSpeedMHz / 1000).toFixed(2)} GHz
        </span>
      }
      footer={
        <div className="metric-summary-temperature">
          <div className="metric-summary-temperature-label">
            <ThermometerHalf aria-hidden="true" />
            <span>
              {displayTemperatureC === null
                ? "—"
                : `${displayTemperatureC.toFixed(1)}°C`}
            </span>
          </div>
          <div
            className="metric-summary-temperature-track"
            role="progressbar"
            aria-label="CPU temperature"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={
              cpuTemperatureC === null ? undefined : temperatureProgress
            }
          >
            <div
              className="metric-summary-temperature-fill"
              style={{ width: `${temperatureProgress}%` }}
            />
          </div>
        </div>
      }
    />
  );
}
