import React from "react";
import { Hdd, HddNetwork } from "react-bootstrap-icons";
import { DiskInfo } from "../types";
import { useSystemMetrics } from "../store";
import { useLayoutSegment } from "./layout-segment.context";

export function useDiskUsageMetrics(): {
  disk?: DiskInfo;
  diskId?: string;
  usage?: number;
} {
  const segment = useLayoutSegment();
  const diskId = segment?.diskId;
  const { diskUsages } = useSystemMetrics();
  const disk = diskUsages.find((candidate) => candidate.id === diskId);
  const usage =
    disk && disk.usedBytes !== null && disk.totalBytes > 0
      ? Math.min(100, Math.round((disk.usedBytes / disk.totalBytes) * 100))
      : undefined;
  return { disk, diskId, usage };
}

export function DiskUsageWidget(): React.JSX.Element {
  const { disk, diskId, usage } = useDiskUsageMetrics();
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
          {usage === undefined ? "—" : `${usage}%`}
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
        {disk
          ? disk.usedBytes === null
            ? `Usage unavailable / ${(disk.totalBytes / 1e9).toFixed(1)} GB`
            : `${(disk.usedBytes / 1e9).toFixed(1)} / ${(disk.totalBytes / 1e9).toFixed(1)} GB`
          : "—"}
      </span>
    </div>
  );
}