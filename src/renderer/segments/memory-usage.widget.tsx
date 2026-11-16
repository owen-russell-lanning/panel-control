import React from "react";
import { useDisplaySystemMetrics } from "../store";

export function MemoryUsageWidget(): React.JSX.Element {
  const { memoryUsage, memoryUsedBytes, memoryTotalBytes } = useDisplaySystemMetrics();
  const usedGb = (memoryUsedBytes / 1000 ** 3).toFixed(1);
  const totalGb = (memoryTotalBytes / 1000 ** 3).toFixed(1);
  return (
    <div className="w-100 h-100 d-flex flex-column align-items-center justify-content-center">
      <span className="fs-2 fw-semibold text-body tabular-nums">{memoryUsage}%</span>
      <span className="small text-body-secondary tabular-nums">
        {usedGb} / {totalGb} GB
      </span>
    </div>
  );
}