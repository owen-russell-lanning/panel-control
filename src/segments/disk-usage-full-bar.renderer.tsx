import React from "react";
import { Hdd, HddNetwork } from "react-bootstrap-icons";
import { MetricFullBar } from "../components/MetricBar";
import { useDiskUsageMetrics } from "./disk-usage.widget";

export function DiskUsageFullBarRenderer(): React.JSX.Element {
  const { disk, diskId, usage, displayText } = useDiskUsageMetrics();
  const label = disk?.label ?? (diskId ? "Disk unavailable" : "Select a disk");
  const isNetworkDisk = disk?.id.startsWith("network:") ?? false;

  return (
    <MetricFullBar
      className="disk-usage-full-bar"
      ariaLabel={`${disk?.label ?? "Disk"} usage`}
      unavailableText="Usage unavailable"
      value={usage}
      icon={
        <>
          {isNetworkDisk && (
            <HddNetwork
              className="disk-usage-network-icon"
              aria-hidden="true"
            />
          )}
          {disk && !isNetworkDisk && (
            <Hdd className="disk-usage-network-icon" aria-hidden="true" />
          )}
        </>
      }
      label={label}
      labelTitle={label}
      valueClassName="disk-usage-full-bar-details"
      valueContent={displayText}
    />
  );
}
