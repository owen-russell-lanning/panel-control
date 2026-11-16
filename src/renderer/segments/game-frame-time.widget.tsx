import React, { useEffect, useRef } from "react";
import {
  CategoryScale,
  Chart,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from "chart.js";
import { useAppSelector } from "../store/hooks";
import { useAccentColor } from "../hooks/use-accent-color";

Chart.register(
  CategoryScale,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip
);

const EMPTY_SAMPLES: number[] = [];

export function GameFrameTimeWidget(): React.JSX.Element {
  const frameTimeSamples = useAppSelector(
    (state) => state.game.currentGame?.frameTimeSamples ?? EMPTY_SAMPLES
  );
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<Chart<"line"> | undefined>(undefined);
  const accentColor = useAccentColor(canvasRef);
  const latestFrameTime = frameTimeSamples.at(-1);

  useEffect(() => {
    if (!canvasRef.current) {
      return;
    }

    const chart = new Chart(canvasRef.current, {
      type: "line",
      data: {
        labels: [],
        datasets: [
          {
            data: [],
            borderColor: accentColor,
            borderWidth: 2,
            pointRadius: 0,
            tension: 0.2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { intersect: false, mode: "index" },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (context) => `${Number(context.parsed.y).toFixed(2)} ms`,
            },
          },
        },
        scales: {
          x: { display: false },
          y: { display: false, beginAtZero: false },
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
    chart.data.datasets[0].borderColor = accentColor;
    chart.update("none");
  }, [accentColor]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) {
      return;
    }
    chart.data.labels = frameTimeSamples.map((_, index) => String(index));
    chart.data.datasets[0].data = frameTimeSamples;
    chart.update("none");
  }, [frameTimeSamples]);

  return (
    <div className="game-frame-time-widget">
      <div className="game-frame-time-heading">
        <span className="game-frame-time-label">Frame time</span>
        <span className="game-frame-time-value">
          {latestFrameTime === undefined
            ? "Unavailable"
            : `${latestFrameTime.toFixed(2)} ms`}
        </span>
      </div>
      <div className="game-frame-time-chart">
        <canvas ref={canvasRef} />
      </div>
    </div>
  );
}
