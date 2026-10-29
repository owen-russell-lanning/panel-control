import { createContext, useContext } from "react";
import { SystemMetrics } from "../types";
import { useAppSelector } from "./hooks";

const SystemMetricsContext = createContext<SystemMetrics | undefined>(undefined);

export const SystemMetricsProvider = SystemMetricsContext.Provider;

export function useSystemMetrics(): SystemMetrics {
  const preview = useContext(SystemMetricsContext);
  const cpuUsage = useAppSelector((state) => state.system.cpuUsage);
  return preview ?? { cpuUsage };
}
