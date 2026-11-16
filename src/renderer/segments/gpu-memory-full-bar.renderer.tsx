import React from "react";
import { Memory } from "react-bootstrap-icons";
import { MetricFullBar } from "../components/MetricBar";
import { formatGpuLabel } from "../../shared/utils";
import { useGpuMemoryMetrics } from "./gpu-memory.widget";

export function GpuMemoryFullBarRenderer(): React.JSX.Element {
  const { gpu, gpuId, usage, displayText } = useGpuMemoryMetrics();
  const label = gpu
    ? formatGpuLabel(gpu.label)
    : gpuId
      ? "GPU unavailable"
      : "Select a GPU";

  return (
    <MetricFullBar
      className="gpu-memory-full-bar"
      ariaLabel={`${formatGpuLabel(gpu?.label) ?? "GPU"} memory usage`}
      unavailableText="Usage unavailable"
      value={usage}
      icon={<Memory className="gpu-memory-full-bar-icon" aria-hidden="true" />}
      label={label}
      labelTitle={label}
      valueContent={displayText}
    />
  );
}
