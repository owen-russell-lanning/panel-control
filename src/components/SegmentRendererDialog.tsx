import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { XLg } from "react-bootstrap-icons";
import { SystemMetricsProvider } from "../store";
import { useAppSelector } from "../store/hooks";
import { resolveSegmentRenderer, Segment } from "../segments";
import { LayoutSegmentContext } from "../segments/layout-segment.context";
import { LayoutSegment, SystemMetrics } from "../types";

const PREVIEW_REFRESH_MS = 5000;

interface Props {
  definition: Segment;
  segment: LayoutSegment;
  onSelect: (rendererId: string) => void;
  onClose: () => void;
}

export function SegmentRendererDialog({
  definition,
  segment,
  onSelect,
  onClose,
}: Props): React.JSX.Element {
  const cpuUsage = useAppSelector((state) => state.system.cpuUsage);
  const cpuSpeedMHz = useAppSelector((state) => state.system.cpuSpeedMHz);
  const cpuCoreUsages = useAppSelector((state) => state.system.cpuCoreUsages);
  const cpuTemperatureC = useAppSelector(
    (state) => state.system.cpuTemperatureC
  );
  const gpuTemperatureC = useAppSelector(
    (state) => state.system.gpuTemperatureC
  );
  const gpuUsages = useAppSelector((state) => state.system.gpuUsages);
  const memoryUsage = useAppSelector((state) => state.system.memoryUsage);
  const memoryUsedBytes = useAppSelector((state) => state.system.memoryUsedBytes);
  const memoryTotalBytes = useAppSelector((state) => state.system.memoryTotalBytes);
  const diskUsages = useAppSelector((state) => state.system.diskUsages);
  const latestCpuRef = useRef(cpuUsage);
  const latestCpuSpeedRef = useRef(cpuSpeedMHz);
  const latestCpuCoreUsagesRef = useRef(cpuCoreUsages);
  const latestCpuTemperatureRef = useRef(cpuTemperatureC);
  const latestGpuTemperatureRef = useRef(gpuTemperatureC);
  const latestGpuUsagesRef = useRef(gpuUsages);
  const latestMemoryRef = useRef(memoryUsage);
  const latestMemoryUsedRef = useRef(memoryUsedBytes);
  const latestMemoryTotalRef = useRef(memoryTotalBytes);
  const latestDiskUsagesRef = useRef(diskUsages);
  const [previewMetrics, setPreviewMetrics] = useState<SystemMetrics>({
    cpuUsage,
    cpuSpeedMHz,
    cpuCoreUsages,
    cpuTemperatureC,
    gpuTemperatureC,
    gpuUsages,
    memoryUsage,
    memoryUsedBytes,
    memoryTotalBytes,
    diskUsages,
  });

  useEffect(() => {
    latestCpuRef.current = cpuUsage;
  }, [cpuUsage]);

  useEffect(() => {
    latestCpuSpeedRef.current = cpuSpeedMHz;
  }, [cpuSpeedMHz]);

  useEffect(() => {
    latestCpuCoreUsagesRef.current = cpuCoreUsages;
  }, [cpuCoreUsages]);

  useEffect(() => {
    latestCpuTemperatureRef.current = cpuTemperatureC;
  }, [cpuTemperatureC]);

  useEffect(() => {
    latestGpuTemperatureRef.current = gpuTemperatureC;
  }, [gpuTemperatureC]);

  useEffect(() => {
    latestGpuUsagesRef.current = gpuUsages;
  }, [gpuUsages]);

  useEffect(() => {
    latestMemoryRef.current = memoryUsage;
  }, [memoryUsage]);

  useEffect(() => {
    latestMemoryUsedRef.current = memoryUsedBytes;
    latestMemoryTotalRef.current = memoryTotalBytes;
  }, [memoryUsedBytes, memoryTotalBytes]);

  useEffect(() => {
    latestDiskUsagesRef.current = diskUsages;
  }, [diskUsages]);

  useEffect(() => {
    const interval = setInterval(() => {
      setPreviewMetrics({
        cpuUsage: latestCpuRef.current,
        cpuSpeedMHz: latestCpuSpeedRef.current,
        cpuCoreUsages: latestCpuCoreUsagesRef.current,
        cpuTemperatureC: latestCpuTemperatureRef.current,
        gpuTemperatureC: latestGpuTemperatureRef.current,
        gpuUsages: latestGpuUsagesRef.current,
        memoryUsage: latestMemoryRef.current,
        memoryUsedBytes: latestMemoryUsedRef.current,
        memoryTotalBytes: latestMemoryTotalRef.current,
        diskUsages: latestDiskUsagesRef.current,
      });
    }, PREVIEW_REFRESH_MS);
    return () => clearInterval(interval);
  }, []);

  const selectedRenderer = resolveSegmentRenderer(definition, segment);
  const SegmentIcon = definition.icon;

  return createPortal(
    <div className="dialog-backdrop" onClick={onClose}>
      <div
        className="dialog-panel renderer-dialog p-4"
        role="dialog"
        aria-modal="true"
        aria-label={`Choose renderer for ${definition.name}`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="d-flex align-items-center justify-content-between mb-3">
          <h2 className="page-title mb-0">Choose renderer</h2>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <XLg size={16} />
          </button>
        </div>
        <SystemMetricsProvider value={previewMetrics}>
          <LayoutSegmentContext.Provider value={segment}>
            <div className="renderer-preview-grid">
              {definition.renderers.map((renderer) => {
                const Renderer = renderer.component;
                const isSelected = renderer.id === selectedRenderer?.id;
                return (
                  <button
                    key={renderer.id}
                    type="button"
                    className={`renderer-preview-card ${
                      isSelected ? "selected" : ""
                    }`}
                    aria-pressed={isSelected}
                    onClick={() => onSelect(renderer.id)}
                  >
                    <div
                      className={`renderer-preview-tile settings-panel ${
                        [
                          "disk-usage",
                          "cpu-temperature",
                          "gpu-temperature",
                        ].includes(definition.id) &&
                        renderer.id === "full-bar"
                          ? `${definition.id}-full-segment`
                          : ""
                      }`}
                      style={{
                        height: `calc(var(--layout-cell-size) * ${definition.cellHeight} + var(--layout-grid-gap) * ${definition.cellHeight - 1})`,
                      }}
                    >
                      {![
                        "disk-usage",
                        "cpu-temperature",
                        "gpu-temperature",
                      ].includes(definition.id) && (
                        <div className="d-flex align-items-center gap-2 layout-grid-segment-header">
                          {SegmentIcon && (
                            <SegmentIcon
                              size={16}
                              className="text-body-secondary"
                            />
                          )}
                          <span className="fw-medium text-body text-truncate">
                            {definition.name}
                          </span>
                        </div>
                      )}
                      <Renderer />
                    </div>
                    <span className="fw-medium text-body">{renderer.name}</span>
                  </button>
                );
              })}
            </div>
          </LayoutSegmentContext.Provider>
        </SystemMetricsProvider>
      </div>
    </div>,
    document.body
  );
}
