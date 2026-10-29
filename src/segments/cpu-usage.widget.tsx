import React from "react";
import { useAppSelector } from "../store/hooks";

export function CpuUsageWidget(): React.JSX.Element {
  const cpuUsage = useAppSelector((state) => state.system.cpuUsage);

  return (
    <div className="flex-grow-1 w-100 d-flex align-items-center justify-content-center">
      <span className="fs-2 fw-semibold text-body tabular-nums">{cpuUsage}%</span>
    </div>
  );
}
