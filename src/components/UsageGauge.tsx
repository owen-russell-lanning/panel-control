import React, { useEffect, useRef } from "react";
import { ArcElement, Chart, DoughnutController, Tooltip } from "chart.js";

Chart.register(DoughnutController, ArcElement, Tooltip);

const TRACK_COLOR = "rgba(255, 255, 255, 0.08)";

const getAccentColor = (): string =>
  getComputedStyle(document.documentElement).getPropertyValue("--bs-primary").trim() ||
  "#0d6efd";

interface Props {
  value: number | null;
}

export function UsageGauge({ value }: Props): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<Chart<"doughnut"> | undefined>(undefined);
  const clamped =
    value === null ? 0 : Math.max(0, Math.min(100, value));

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
            backgroundColor: [getAccentColor(), TRACK_COLOR],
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
    chart.data.datasets[0].data = [clamped, 100 - clamped];
    chart.data.datasets[0].backgroundColor = [getAccentColor(), TRACK_COLOR];
    chart.update();
  }, [clamped]);

  return (
    <div className="usage-gauge">
      <canvas ref={canvasRef} />
      <span className="usage-gauge-value text-body">
        {value === null ? "—" : `${clamped}%`}
      </span>
    </div>
  );
}