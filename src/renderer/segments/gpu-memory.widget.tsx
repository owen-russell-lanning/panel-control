import React from "react";
import { Memory } from "react-bootstrap-icons";
import { MetricBar } from "../components/MetricBar";
import { GpuInfo } from "../../shared/types";
import { formatGpuLabel } from "../../shared/utils";
import { useDisplaySystemMetrics, useSystemMetrics } from "../store";
import { useLayoutSegment } from "./layout-segment.context";

const toUsage = (gpu?: GpuInfo): number | undefined =>
  gpu && gpu.memoryUsedBytes !== null && gpu.memoryTotalBytes > 0
    ? Math.min(
        100,
        Math.round((gpu.memoryUsedBytes / gpu.memoryTotalBytes) * 100)
      )
    : undefined;

const toCapacityText = (gpu?: GpuInfo): string => {
  if (!gpu || gpu.memoryTotalBytes <= 0) {
    return "—";
  }
  if (gpu.memoryUsedBytes === null) {
    return `Usage unavailable / ${(gpu.memoryTotalBytes / 1e9).toFixed(1)} GB`;
  }
  return `${(gpu.memoryUsedBytes / 1e9).toFixed(1)} / ${(gpu.memoryTotalBytes / 1e9).toFixed(1)} GB`;
};

const toUsedText = (gpu?: GpuInfo): string => {
  if (!gpu || gpu.memoryUsedBytes === null) {
    return "—";
  }
  const usedGb = gpu.memoryUsedBytes / 1e9;
  return `${usedGb >= 10 ? usedGb.toFixed(0) : usedGb.toFixed(1)} GB`;
};

export function useGpuMemoryMetrics(): {
  gpu?: GpuInfo;
  gpuId?: string;
  usage?: number;
  displayText: string;
  usedText: string;
  capacityText: string;
} {
  const segment = useLayoutSegment();
  const gpuId = segment?.gpuId;
  const { gpuUsages } = useSystemMetrics();
  const { gpuUsages: displayGpuUsages } = useDisplaySystemMetrics();
  const gpu = gpuUsages.find((candidate) => candidate.id === gpuId);
  const displayGpu = displayGpuUsages.find(
    (candidate) => candidate.id === gpuId
  );
  const displayUsage = toUsage(displayGpu);
  return {
    gpu,
    gpuId,
    usage: toUsage(gpu),
    displayText: displayUsage === undefined ? "—" : `${displayUsage}%`,
    usedText: toUsedText(displayGpu),
    capacityText: toCapacityText(displayGpu),
  };
}

export function GpuMemoryWidget(): React.JSX.Element {
  const { gpu, gpuId, usage, displayText, capacityText } = useGpuMemoryMetrics();
  const label = gpu
    ? formatGpuLabel(gpu.label)
    : gpuId
      ? "GPU unavailable"
      : "Select a GPU";

  return (
    <div className="gpu-memory-widget">
      <div className="gpu-memory-heading">
        <div className="gpu-memory-name-group">
          {gpu && <Memory className="gpu-memory-icon" aria-hidden="true" />}
          <span className="gpu-memory-name" title={gpu?.label}>
            {label}
          </span>
        </div>
        <span className="gpu-memory-percent tabular-nums">{displayText}</span>
      </div>
      <MetricBar
        ariaLabel={`${formatGpuLabel(gpu?.label) ?? "GPU"} memory usage`}
        unavailableText="Usage unavailable"
        trackClassName="gpu-memory-track"
        fillClassName="gpu-memory-fill"
        value={usage}
      />
      <span className="gpu-memory-capacity tabular-nums">{capacityText}</span>
    </div>
  );
}
