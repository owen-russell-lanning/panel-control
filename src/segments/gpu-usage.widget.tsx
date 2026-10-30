import React from "react";
import { useDisplaySystemMetrics } from "../store";
import { useLayoutSegment } from "./layout-segment.context";

export function GpuUsageWidget(): React.JSX.Element {
  const segment = useLayoutSegment();
  const { gpuUsages } = useDisplaySystemMetrics();
  const gpu = gpuUsages.find((candidate) => candidate.id === segment?.gpuId);

  return (
    <div className="flex-grow-1 w-100 d-flex flex-column align-items-center justify-content-center">
      <span className="fs-2 fw-semibold text-body tabular-nums">
        {gpu?.usage === null || !gpu ? "—" : `${gpu.usage}%`}
      </span>
    </div>
  );
}
