import React from "react";
import { useSystemMetrics } from "../store";

export function CpuUsageWidget(): React.JSX.Element {
  const { cpuUsage } = useSystemMetrics();

  return (
    <div className="flex-grow-1 w-100 d-flex align-items-center justify-content-center">
      <span className="fs-2 fw-semibold text-body tabular-nums">{cpuUsage}%</span>
    </div>
  );
}
