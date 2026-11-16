import { createContext, useContext, useEffect, useState } from "react";
import { SystemMetrics } from "../../shared/types";
import { useAppSelector, useAppStore } from "./hooks";
import type { RootState } from ".";

const SystemMetricsContext = createContext<SystemMetrics | undefined>(undefined);

export const SystemMetricsProvider = SystemMetricsContext.Provider;

export const DISPLAY_METRICS_UPDATE_MS = 500;

const readSystemMetrics = (state: RootState): SystemMetrics => ({
  cpuUsage: state.system.cpuUsage,
  cpuSpeedMHz: state.system.cpuSpeedMHz,
  cpuCoreUsages: state.system.cpuCoreUsages,
  cpuTemperatureC: state.system.cpuTemperatureC,
  gpuTemperatureC: state.system.gpuTemperatureC,
  gpuUsages: state.system.gpuUsages,
  memoryUsage: state.system.memoryUsage,
  memoryUsedBytes: state.system.memoryUsedBytes,
  memoryTotalBytes: state.system.memoryTotalBytes,
  diskUsages: state.system.diskUsages,
  hostname: state.system.hostname,
});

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
  const hostname = useAppSelector((state) => state.system.hostname);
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
    hostname,
  };
}

export function useDisplaySystemMetrics(): SystemMetrics {
  const preview = useContext(SystemMetricsContext);
  const store = useAppStore();
  const [metrics, setMetrics] = useState<SystemMetrics>(() =>
    readSystemMetrics(store.getState())
  );

  useEffect(() => {
    let lastUpdateAt = 0;
    const unsubscribe = store.subscribe(() => {
      const now = Date.now();
      if (now - lastUpdateAt < DISPLAY_METRICS_UPDATE_MS) {
        return;
      }
      lastUpdateAt = now;
      setMetrics(readSystemMetrics(store.getState()));
    });
    return unsubscribe;
  }, [store]);

  return preview ?? metrics;
}
