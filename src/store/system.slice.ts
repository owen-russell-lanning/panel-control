import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import { SystemMetrics } from "../types";

interface SystemState {
  cpuUsage: number;
  cpuSpeedMHz: number;
  cpuCoreUsages: number[];
  memoryUsage: number;
  memoryUsedBytes: number;
  memoryTotalBytes: number;
}

const initialState: SystemState = {
  cpuUsage: 0,
  cpuSpeedMHz: 0,
  cpuCoreUsages: [],
  memoryUsage: 0,
  memoryUsedBytes: 0,
  memoryTotalBytes: 0,
};

export const systemSlice = createSlice({
  name: "system",
  initialState,
  reducers: {
    setSystemMetrics: (state, action: PayloadAction<SystemMetrics>) => {
      state.cpuUsage = action.payload.cpuUsage;
      state.cpuSpeedMHz = action.payload.cpuSpeedMHz;
      state.cpuCoreUsages = action.payload.cpuCoreUsages;
      state.memoryUsage = action.payload.memoryUsage;
      state.memoryUsedBytes = action.payload.memoryUsedBytes;
      state.memoryTotalBytes = action.payload.memoryTotalBytes;
    },
  },
});

export const { setSystemMetrics } = systemSlice.actions;
export const systemReducer = systemSlice.reducer;
