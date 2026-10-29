import React from "react";
import { UsageGauge } from "../components/UsageGauge";
import { useSystemMetrics } from "../store";
import { useLayoutSegment } from "./layout-segment.context";

export function GpuUsageGaugeRenderer(): React.JSX.Element {
  const segment = useLayoutSegment();
  const { gpuUsages } = useSystemMetrics();
  const gpu = gpuUsages.find((candidate) => candidate.id === segment?.gpuId);

  return (
    <div className="flex-grow-1 w-100 d-flex flex-column align-items-center justify-content-center">
      <UsageGauge value={gpu?.usage ?? null} />
    </div>
  );
}
