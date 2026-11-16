import React from "react";
import { GpuCard, Memory, ThermometerHalf } from "react-bootstrap-icons";
import { MetricBar } from "../components/MetricBar";
import { UsageGauge } from "../components/UsageGauge";
import { formatGpuLabel } from "../../shared/utils";
import { useDisplaySystemMetrics, useSystemMetrics } from "../store";
import { useGpuMemoryMetrics } from "./gpu-memory.widget";
import { useLayoutSegment } from "./layout-segment.context";

export function GpuUsageGaugeRenderer(): React.JSX.Element {
  const segment = useLayoutSegment();
  const { gpuUsages, gpuTemperatureC } = useSystemMetrics();
  const { gpuUsages: displayGpuUsages, gpuTemperatureC: displayTemperatureC } =
    useDisplaySystemMetrics();
  const memory = useGpuMemoryMetrics();
  const gpu = gpuUsages.find((candidate) => candidate.id === segment?.gpuId);
  const displayGpu = displayGpuUsages.find(
    (candidate) => candidate.id === segment?.gpuId
  );

  return (
    <div className="gpu-summary-widget">
      <div className="gpu-summary-title">
        <GpuCard aria-hidden="true" />
        <span className="text-body text-truncate">{formatGpuLabel(gpu?.label)}</span>
      </div>
      <UsageGauge
        className="metric-summary-gauge"
        value={gpu?.usage ?? null}
        displayValue={displayGpu?.usage ?? null}
        secondaryValue={
          <span className="usage-gauge-secondary-value text-body">
            {gpu === undefined || gpu.usage === null ? "—" : `${gpu.usage}%`}
          </span>
        }
        footer={
          <div className="gpu-summary-footer">
            <div className="metric-summary-memory">
              <div className="metric-summary-memory-label">
                <Memory aria-hidden="true" />
                <span>{memory.usedText}</span>
              </div>
              <MetricBar
                ariaLabel={`${formatGpuLabel(gpu?.label)} memory usage`}
                unavailableText="Usage unavailable"
                trackClassName="metric-summary-memory-track"
                fillClassName="metric-summary-memory-fill"
                value={memory.usage}
              />
            </div>
            <div className="metric-summary-temperature">
              <div className="metric-summary-temperature-label">
                <ThermometerHalf aria-hidden="true" />
                <span>
                  {displayTemperatureC === null
                    ? "—"
                    : `${displayTemperatureC.toFixed(1)}°C`}
                </span>
              </div>
              <MetricBar
                ariaLabel="GPU temperature"
                unavailableText="Temperature unavailable"
                trackClassName="metric-summary-temperature-track"
                fillClassName="metric-summary-temperature-fill"
                value={gpuTemperatureC}
                unit="°C"
              />
            </div>
          </div>
        }
      />
    </div>
  );
}
