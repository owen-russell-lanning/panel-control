import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import { DisplayInfo } from "../../shared/types";

interface DisplaysState {
  displays: DisplayInfo[];
  isLoading: boolean;
}

const initialState: DisplaysState = {
  displays: [],
  isLoading: false,
};

export const loadDisplays = createAsyncThunk("displays/load", async () => {
  if (!window.panel?.display) {
    return [];
  }
  return await window.panel.display.list();
});

export const displaysSlice = createSlice({
  name: "displays",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(loadDisplays.pending, (state) => {
        state.isLoading = true;
      })
      .addCase(loadDisplays.fulfilled, (state, action) => {
        state.isLoading = false;
        state.displays = action.payload;
      })
      .addCase(loadDisplays.rejected, (state) => {
        state.isLoading = false;
      });
  },
});

export const displaysReducer = displaysSlice.reducer;
