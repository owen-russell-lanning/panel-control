import React from "react";
import { useAppSelector } from "../store/hooks";

export function useAppUsageMetrics(): {
  cpuText: string;
  memoryText: string;
} {
  const { cpuUsage, memoryBytes } = useAppSelector((state) => state.app);
  return {
    cpuText: `${cpuUsage.toFixed(1)}%`,
    memoryText: `${Math.round(memoryBytes / 1e6)} MB`,
  };
}

export function AppUsageWidget(): React.JSX.Element {
  const { cpuText, memoryText } = useAppUsageMetrics();

  return (
    <div className="app-usage-widget">
      <div className="app-usage-pair">
        <span className="app-usage-label">CPU</span>
        <span className="app-usage-value tabular-nums">{cpuText}</span>
      </div>
      <div className="app-usage-pair">
        <span className="app-usage-label">Memory</span>
        <span className="app-usage-value tabular-nums">{memoryText}</span>
      </div>
    </div>
  );
}
