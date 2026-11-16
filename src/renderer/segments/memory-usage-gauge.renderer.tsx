import React from "react";
import { UsageGauge } from "../components/UsageGauge";
import { useDisplaySystemMetrics, useSystemMetrics } from "../store";

export function MemoryUsageGaugeRenderer(): React.JSX.Element {
  const { memoryUsage } = useSystemMetrics();
  const {
    memoryUsage: displayMemoryUsage,
    memoryUsedBytes,
    memoryTotalBytes,
  } = useDisplaySystemMetrics();
  const usedGb = (memoryUsedBytes / 1000 ** 3).toFixed(1);
  const totalGb = (memoryTotalBytes / 1000 ** 3).toFixed(1);
  return (
    <div className="w-100 h-100 d-flex flex-column align-items-center justify-content-center">
      <UsageGauge value={memoryUsage} displayValue={displayMemoryUsage} />
      <span className="small text-body-secondary tabular-nums">
        {usedGb} / {totalGb} GB
      </span>
    </div>
  );
}