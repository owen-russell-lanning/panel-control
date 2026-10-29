import React from "react";
import { useSystemMetrics } from "../store";

export function CpuCoreUsageHeatmapRenderer(): React.JSX.Element {
  const { cpuCoreUsages } = useSystemMetrics();
  const columnCount = Math.min(
    cpuCoreUsages.length,
    8,
    Math.max(1, Math.round(Math.sqrt(cpuCoreUsages.length * 1.25)))
  );
  const rowCount = Math.ceil(cpuCoreUsages.length / columnCount);

  if (cpuCoreUsages.length === 0) {
    return (
      <div className="w-100 h-100 d-flex align-items-center justify-content-center text-body-secondary">
        No core data available
      </div>
    );
  }

  return (
    <div
      className="cpu-core-heatmap"
      role="list"
      aria-label="CPU core usage"
      style={{
        gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${rowCount}, minmax(0, 1fr))`,
      }}
    >
      {cpuCoreUsages.map((usage, index) => {
        const clampedUsage = Math.max(0, Math.min(100, usage));
        return (
          <div
            key={index}
            className="cpu-core-heatmap-tile"
            role="listitem"
            aria-label={`Core ${index + 1}: ${clampedUsage.toFixed(1)}%`}
            style={{
              backgroundColor: `color-mix(in oklab, var(--bs-body-bg) ${100 - clampedUsage}%, var(--bs-primary) ${clampedUsage}%)`,
            }}
          />
        );
      })}
    </div>
  );
}