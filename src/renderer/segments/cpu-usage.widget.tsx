import React from "react";
import { useDisplaySystemMetrics } from "../store";

export function CpuUsageWidget(): React.JSX.Element {
  const { cpuUsage, cpuSpeedMHz } = useDisplaySystemMetrics();
  const speedGHz = (cpuSpeedMHz / 1000).toFixed(2);

  return (
    <div className="flex-grow-1 w-100 d-flex flex-column align-items-center justify-content-center">
      <span className="fs-2 fw-semibold text-body tabular-nums">{cpuUsage}%</span>
      <span className="small text-body-secondary tabular-nums">{speedGHz} GHz</span>
    </div>
  );
}
