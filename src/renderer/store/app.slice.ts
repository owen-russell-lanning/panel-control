import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import { AppMetrics } from "../../shared/types";

interface AppState {
  cpuUsage: number;
  memoryBytes: number;
}

const initialState: AppState = {
  cpuUsage: 0,
  memoryBytes: 0,
};

export const appSlice = createSlice({
  name: "app",
  initialState,
  reducers: {
    setAppMetrics: (state, action: PayloadAction<AppMetrics>) => {
      state.cpuUsage = action.payload.cpuUsage;
      state.memoryBytes = action.payload.memoryBytes;
    },
  },
});

export const { setAppMetrics } = appSlice.actions;
export const appReducer = appSlice.reducer;
