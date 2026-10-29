import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import { SystemMetrics } from "../types";

interface SystemState {
  cpuUsage: number;
}

const initialState: SystemState = {
  cpuUsage: 0,
};

export const systemSlice = createSlice({
  name: "system",
  initialState,
  reducers: {
    setSystemMetrics: (state, action: PayloadAction<SystemMetrics>) => {
      state.cpuUsage = action.payload.cpuUsage;
    },
  },
});

export const { setSystemMetrics } = systemSlice.actions;
export const systemReducer = systemSlice.reducer;
