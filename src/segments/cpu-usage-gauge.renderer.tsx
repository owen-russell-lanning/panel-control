import React from "react";
import { UsageGauge } from "../components/UsageGauge";
import { useSystemMetrics } from "../store";

export function CpuUsageGaugeRenderer(): React.JSX.Element {
  const { cpuUsage, cpuSpeedMHz } = useSystemMetrics();
  const speedGHz = (cpuSpeedMHz / 1000).toFixed(2);

  return (
    <div className="flex-grow-1 w-100 d-flex flex-column align-items-center justify-content-center">
      <UsageGauge value={cpuUsage} />
      <span className="small text-body-secondary tabular-nums">{speedGHz} GHz</span>
    </div>
  );
}
