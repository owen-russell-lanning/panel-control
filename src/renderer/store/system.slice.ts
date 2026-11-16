import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import { DiskInfo, GpuInfo, SystemMetrics } from "../../shared/types";

interface SystemState {
  cpuUsage: number;
  cpuSpeedMHz: number;
  cpuCoreUsages: number[];
  cpuTemperatureC: number | null;
  gpuTemperatureC: number | null;
  gpuUsages: GpuInfo[];
  memoryUsage: number;
  memoryUsedBytes: number;
  memoryTotalBytes: number;
  diskUsages: DiskInfo[];
  hostname?: string;
}

const initialState: SystemState = {
  cpuUsage: 0,
  cpuSpeedMHz: 0,
  cpuCoreUsages: [],
  cpuTemperatureC: null,
  gpuTemperatureC: null,
  gpuUsages: [],
  memoryUsage: 0,
  memoryUsedBytes: 0,
  memoryTotalBytes: 0,
  diskUsages: [],
  hostname: undefined,
};

export const systemSlice = createSlice({
  name: "system",
  initialState,
  reducers: {
    setSystemMetrics: (state, action: PayloadAction<SystemMetrics>) => {
      state.cpuUsage = action.payload.cpuUsage;
      state.cpuSpeedMHz = action.payload.cpuSpeedMHz;
      state.cpuCoreUsages = action.payload.cpuCoreUsages;
      state.cpuTemperatureC = action.payload.cpuTemperatureC;
      state.gpuTemperatureC = action.payload.gpuTemperatureC;
      state.gpuUsages = action.payload.gpuUsages;
      state.memoryUsage = action.payload.memoryUsage;
      state.memoryUsedBytes = action.payload.memoryUsedBytes;
      state.memoryTotalBytes = action.payload.memoryTotalBytes;
      state.diskUsages = action.payload.diskUsages;
      state.hostname = action.payload.hostname;
    },
  },
});

export const { setSystemMetrics } = systemSlice.actions;
export const systemReducer = systemSlice.reducer;
