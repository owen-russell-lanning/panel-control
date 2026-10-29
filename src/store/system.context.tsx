import { createContext, useContext } from "react";
import { SystemMetrics } from "../types";
import { useAppSelector } from "./hooks";

const SystemMetricsContext = createContext<SystemMetrics | undefined>(undefined);

export const SystemMetricsProvider = SystemMetricsContext.Provider;

export function useSystemMetrics(): SystemMetrics {
  const preview = useContext(SystemMetricsContext);
  const cpuUsage = useAppSelector((state) => state.system.cpuUsage);
  const cpuSpeedMHz = useAppSelector((state) => state.system.cpuSpeedMHz);
  const memoryUsage = useAppSelector((state) => state.system.memoryUsage);
  const memoryUsedBytes = useAppSelector((state) => state.system.memoryUsedBytes);
  const memoryTotalBytes = useAppSelector((state) => state.system.memoryTotalBytes);
  return preview ?? {
    cpuUsage,
    cpuSpeedMHz,
    memoryUsage,
    memoryUsedBytes,
    memoryTotalBytes,
  };
}
