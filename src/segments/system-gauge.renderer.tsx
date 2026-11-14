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
      />
      <div className="cpu-gauge-temperature d-flex align-items-center gap-1">
        <ThermometerHalf size={12} aria-hidden="true" />
        <span
          className="text-body-secondary text-end"
          style={{ minWidth: "1.5rem", fontSize: "0.7rem", marginLeft: "0.3rem" }}
        >
          {displayTemperatureC === null
            ? "—"
            : `${Math.round(displayTemperatureC)}C`}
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
          className="text-body-secondary text-end"
          style={{ minWidth: "1.5rem", fontSize: "0.7rem", marginLeft: "0.3rem" }}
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
