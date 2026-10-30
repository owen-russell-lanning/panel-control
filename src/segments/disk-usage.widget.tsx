import React from "react";
import { Hdd, HddNetwork } from "react-bootstrap-icons";
import { DiskInfo } from "../types";
import { useDisplaySystemMetrics, useSystemMetrics } from "../store";
import { useLayoutSegment } from "./layout-segment.context";

const toUsage = (disk?: DiskInfo): number | undefined =>
  disk && disk.usedBytes !== null && disk.totalBytes > 0
    ? Math.min(100, Math.round((disk.usedBytes / disk.totalBytes) * 100))
    : undefined;

export function useDiskUsageMetrics(): {
  disk?: DiskInfo;
  displayDisk?: DiskInfo;
  diskId?: string;
  usage?: number;
  displayUsage?: number;
} {
  const segment = useLayoutSegment();
  const diskId = segment?.diskId;
  const { diskUsages } = useSystemMetrics();
  const { diskUsages: displayDiskUsages } = useDisplaySystemMetrics();
  const disk = diskUsages.find((candidate) => candidate.id === diskId);
  const displayDisk = displayDiskUsages.find(
    (candidate) => candidate.id === diskId
  );
  return {
    disk,
    displayDisk,
    diskId,
    usage: toUsage(disk),
    displayUsage: toUsage(displayDisk),
  };
}

export function DiskUsageWidget(): React.JSX.Element {
  const { disk, displayDisk, diskId, usage, displayUsage } = useDiskUsageMetrics();
  const isNetworkDisk = disk?.id.startsWith("network:") ?? false;

  return (
    <div className="disk-usage-widget">
      <div className="disk-usage-heading">
        <div className="disk-usage-name-group">
          {isNetworkDisk && (
            <HddNetwork
              className="disk-usage-network-icon"
              aria-hidden="true"
            />
          )}
          {disk && !isNetworkDisk && (
            <Hdd className="disk-usage-network-icon" aria-hidden="true" />
          )}
          <span className="disk-usage-name" title={disk?.label}>
            {disk?.label ?? (diskId ? "Disk unavailable" : "Select a disk")}
          </span>
        </div>
        <span className="disk-usage-percent tabular-nums">
          {displayUsage === undefined ? "—" : `${displayUsage}%`}
        </span>
      </div>
      <div
        className="disk-usage-track"
        role="progressbar"
        aria-label={`${disk?.label ?? "Disk"} usage`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={usage}
        aria-valuetext={usage === undefined ? "Usage unavailable" : `${usage}%`}
      >
        <div
          className="disk-usage-fill"
          style={{ width: `${usage ?? 0}%` }}
        />
      </div>
      <span className="disk-usage-capacity tabular-nums">
        {displayDisk
          ? displayDisk.usedBytes === null
            ? `Usage unavailable / ${(displayDisk.totalBytes / 1e9).toFixed(1)} GB`
            : `${(displayDisk.usedBytes / 1e9).toFixed(1)} / ${(displayDisk.totalBytes / 1e9).toFixed(1)} GB`
          : "—"}
      </span>
    </div>
  );
}