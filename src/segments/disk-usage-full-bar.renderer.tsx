import React from "react";
import { Hdd, HddNetwork } from "react-bootstrap-icons";
import { useDiskUsageMetrics } from "./disk-usage.widget";

export function DiskUsageFullBarRenderer(): React.JSX.Element {
  const { disk, diskId, usage, displayUsage } = useDiskUsageMetrics();
  const label = disk?.label ?? (diskId ? "Disk unavailable" : "Select a disk");
  const isNetworkDisk = disk?.id.startsWith("network:") ?? false;

  return (
    <div
      className="disk-usage-full-bar"
      role="progressbar"
      aria-label={`${disk?.label ?? "Disk"} usage`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={usage}
      aria-valuetext={usage === undefined ? "Usage unavailable" : `${usage}%`}
    >
      <div
        className="disk-usage-full-bar-fill"
        style={{ width: `${usage ?? 0}%` }}
      />
      <div className="disk-usage-full-bar-content">
        <div className="disk-usage-full-bar-name-group">
          {isNetworkDisk && (
            <HddNetwork
              className="disk-usage-network-icon"
              aria-hidden="true"
            />
          )}
          {disk && !isNetworkDisk && (
            <Hdd className="disk-usage-network-icon" aria-hidden="true" />
          )}
          <span className="disk-usage-full-bar-name" title={label}>
            {label}
          </span>
        </div>
        <span className="disk-usage-full-bar-details">
          {displayUsage === undefined ? "—" : `${displayUsage}%`}
        </span>
      </div>
    </div>
  );
}