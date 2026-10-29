import React from "react";
import { CpuGauge } from "../components/CpuGauge";
import { useSystemMetrics } from "../store";

export function CpuUsageGaugeRenderer(): React.JSX.Element {
  const { cpuUsage } = useSystemMetrics();

  return (
    <div className="flex-grow-1 w-100 d-flex align-items-center justify-content-center">
      <CpuGauge value={cpuUsage} />
    </div>
  );
}
