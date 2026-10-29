import { createContext, useContext } from "react";
import { SystemMetrics } from "../types";
import { useAppSelector } from "./hooks";

const SystemMetricsContext = createContext<SystemMetrics | undefined>(undefined);

export const SystemMetricsProvider = SystemMetricsContext.Provider;

export function useSystemMetrics(): SystemMetrics {
  const preview = useContext(SystemMetricsContext);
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
  return preview ?? {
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
  };
}
