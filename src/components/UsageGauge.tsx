import React, { useEffect, useRef } from "react";
import { ArcElement, Chart, DoughnutController, Tooltip } from "chart.js";
import { useAccentColor } from "../hooks/use-accent-color";

Chart.register(DoughnutController, ArcElement, Tooltip);

const TRACK_COLOR = "rgba(255, 255, 255, 0.08)";

interface Props {
  value: number | null;
  displayValue?: number | null;
  secondaryValue?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  icon?: React.ReactNode;
}

export function UsageGauge({
  value,
  displayValue,
  secondaryValue,
  footer,
  className,
  icon,
}: Props): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<Chart<"doughnut"> | undefined>(undefined);
  const accentColor = useAccentColor(canvasRef);
  const clamped = value === null ? 0 : Math.max(0, Math.min(100, value));
  const labelValue = displayValue ?? value;
  const label =
    labelValue === null ? "—" : `${Math.max(0, Math.min(100, labelValue))}%`;

  useEffect(() => {
    if (!canvasRef.current) {
      return;
    }
    const chart = new Chart(canvasRef.current, {
      type: "doughnut",
      data: {
        datasets: [
          {
            data: [clamped, 100 - clamped],
            backgroundColor: [accentColor, TRACK_COLOR],
            borderWidth: 0,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        circumference: 180,
        rotation: 270,
        cutout: "78%",
        layout: { padding: 2 },
        animation: { duration: 250 },
        plugins: {
          legend: { display: false },
          tooltip: { enabled: false },
        },
      },
    });
    chartRef.current = chart;
    return () => {
      chart.destroy();
      chartRef.current = undefined;
    };
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) {
      return;
    }
    chart.data.datasets[0].backgroundColor = [accentColor, TRACK_COLOR];
    chart.update("none");
  }, [accentColor]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) {
      return;
    }
    const currentDatasets = chart.data.datasets;
    const dataset = currentDatasets[0];
    if (dataset.data[0] !== clamped || dataset.data[1] !== 100 - clamped) {
      dataset.data = [clamped, 100 - clamped];
      chart.update();
    }
  }, [clamped]);

  return (
    <div className={`usage-gauge ${className ?? ""}`}>
      <div className="usage-gauge-canvas-wrap">
        <canvas ref={canvasRef} />
        <div
          className="usage-gauge-readings"
          style={
            icon !== undefined
              ? {
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: "0.25rem",
                }
              : {
                  flexDirection: "column",
                  alignItems: "center",
                  gap: "2px",
                }
          }
        >
          {icon !== undefined && (
            <div style={{ display: "flex", alignItems: "center", gap: "0.375rem" }}>
              <span className="usage-gauge-icon">{icon}</span>
              <span className="usage-gauge-value text-body">{label}</span>
            </div>
          )}
          {secondaryValue !== undefined && (
            <span className="usage-gauge-secondary-value text-body-secondary">
              {secondaryValue}
            </span>
          )}
        </div>
      </div>
      {footer}
    </div>
  );
}