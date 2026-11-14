import React from "react";
import { Cpu, MotherboardFill, ThermometerHalf, Memory } from "react-bootstrap-icons";
import { UsageGauge } from "../components/UsageGauge";
import { MetricBar } from "../components/MetricBar";
import { useDisplaySystemMetrics, useSystemMetrics } from "../store";

export function SystemGaugeRenderer(): React.JSX.Element {
  const { cpuUsage, cpuTemperatureC, memoryUsage, hostname } = useSystemMetrics();
  const {
    cpuUsage: displayCpuUsage,
    cpuSpeedMHz,
    cpuTemperatureC: displayTemperatureC,
  } = useDisplaySystemMetrics();
  const speedGHz =
    cpuSpeedMHz != null ? (cpuSpeedMHz / 1000).toFixed(2) : "—";

  return (
    <div className="cpu-gauge-summary d-flex flex-column gap-2">
      <div className="gpu-summary-title">
        <MotherboardFill aria-hidden="true" />
        <span className="text-body text-truncate">{hostname ?? "System"}</span>
      </div>
      <UsageGauge
        className="cpu-gauge-chart"
        icon={<Cpu size={18} aria-hidden="true" />}
        value={cpuUsage}
        displayValue={displayCpuUsage}
        secondaryValue={
          <span className="cpu-gauge-speed text-body-secondary small">
            {speedGHz} GHz
          </span>
        }
        footer={
          <div className="gpu-summary-footer">
            <div className="metric-summary-memory">
              <div className="metric-summary-memory-label">
                <Memory aria-hidden="true" />
                <span>{Math.round(memoryUsage)}%</span>
              </div>
              <MetricBar
                ariaLabel="Memory usage"
                unavailableText="Memory unavailable"
                trackClassName="metric-summary-memory-track"
                fillClassName="metric-summary-memory-fill"
                value={memoryUsage}
                unit="%"
              />
            </div>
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
        }
      />
    </div>
  );
}
