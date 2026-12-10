import React from "react";
import { Cpu, ThermometerHalf } from "react-bootstrap-icons";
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
      <UsageGauge
        className="cpu-gauge-chart"
        icon={<Cpu aria-hidden="true" />}
        value={cpuUsage}
        displayValue={displayCpuUsage}
        secondaryValue={
          <span className="cpu-gauge-speed text-body-secondary small">
            {speedGHz} GHz
          </span>
        }
      />
      <div className="gpu-summary-footer">
        <div className="metric-summary-temperature">
          <div className="metric-summary-temperature-label">
            <ThermometerHalf aria-hidden="true" />
            <span>
              {displayTemperatureC === null
                ? "—"
                : `${displayTemperatureC.toFixed(1)}°C`}
            </span>
          </div>
          <MetricBar
            ariaLabel="CPU temperature"
            unavailableText="Temperature unavailable"
            trackClassName="metric-summary-temperature-track"
            fillClassName="metric-summary-temperature-fill"
            value={cpuTemperatureC}
            unit="°C"
          />
        </div>
      </div>
    </div>
  );
}
