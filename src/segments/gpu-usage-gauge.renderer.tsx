import React from "react";
import { GpuCard, ThermometerHalf } from "react-bootstrap-icons";
import { UsageGauge } from "../components/UsageGauge";
import { useDisplaySystemMetrics, useSystemMetrics } from "../store";
import { useLayoutSegment } from "./layout-segment.context";

export function GpuUsageGaugeRenderer(): React.JSX.Element {
  const segment = useLayoutSegment();
  const { gpuUsages, gpuTemperatureC } = useSystemMetrics();
  const { gpuUsages: displayGpuUsages, gpuTemperatureC: displayTemperatureC } =
    useDisplaySystemMetrics();
  const gpu = gpuUsages.find((candidate) => candidate.id === segment?.gpuId);
  const displayGpu = displayGpuUsages.find(
    (candidate) => candidate.id === segment?.gpuId
  );
  const temperatureProgress =
    gpuTemperatureC === null
      ? 0
      : Math.max(0, Math.min(100, gpuTemperatureC));

  return (
    <div className="gpu-summary-widget">
      <div className="gpu-summary-title">
        <GpuCard aria-hidden="true" />
        <span className="text-body text-truncate">{gpu?.label ?? "GPU"}</span>
      </div>
      <UsageGauge
        className="metric-summary-gauge"
        value={gpu?.usage ?? null}
        displayValue={displayGpu?.usage ?? null}
        footer={
          <div className="metric-summary-temperature">
            <div className="metric-summary-temperature-label">
              <ThermometerHalf aria-hidden="true" />
              <span>
                {displayTemperatureC === null
                  ? "—"
                  : `${displayTemperatureC.toFixed(1)}°C`}
              </span>
            </div>
            <div
              className="metric-summary-temperature-track"
              role="progressbar"
              aria-label="GPU temperature"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={
                gpuTemperatureC === null ? undefined : temperatureProgress
              }
            >
              <div
                className="metric-summary-temperature-fill"
                style={{ width: `${temperatureProgress}%` }}
              />
            </div>
          </div>
        }
      />
    </div>
  );
}
