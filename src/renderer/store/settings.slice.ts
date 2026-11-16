import { createAsyncThunk, createSlice, PayloadAction } from "@reduxjs/toolkit";
import { ApplicationSettings } from "../../shared/types";
import { deleteLayout } from "./layouts.slice";

interface SettingsState {
  settings: ApplicationSettings;
  isLoading: boolean;
  hasLoaded: boolean;
  startupFullscreenApplied: boolean;
  activeSubPageId: string | null;
}

const initialState: SettingsState = {
  settings: {},
  isLoading: false,
  hasLoaded: false,
  startupFullscreenApplied: false,
  activeSubPageId: null,
};

export const loadSettings = createAsyncThunk("settings/load", async () => {
  if (!window.panel?.settings) {
    return {} as ApplicationSettings;
  }
  return await window.panel.settings.get();
});

export const updateSettings = createAsyncThunk(
  "settings/update",
  async (partial: Partial<ApplicationSettings>, { getState }) => {
    const state = getState() as { settings: SettingsState };
    const current = state.settings.settings;
    const merged: ApplicationSettings = {
      ...current,
      ...partial,
      ...(partial.theme || current.theme
        ? { theme: { ...current.theme, ...partial.theme } }
        : {}),
    };
    if (window.panel?.settings) {
      return await window.panel.settings.save(merged);
    }
    return merged;
  }
);

export const settingsSlice = createSlice({
  name: "settings",
  initialState,
  reducers: {
    setActiveSubPage: (state, action: PayloadAction<string | null>) => {
      state.activeSubPageId = action.payload;
    },
    markStartupFullscreenApplied: (state) => {
      state.startupFullscreenApplied = true;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loadSettings.pending, (state) => {
        state.isLoading = true;
      })
      .addCase(loadSettings.fulfilled, (state, action) => {
        state.isLoading = false;
        state.hasLoaded = true;
        state.settings = action.payload;
      })
      .addCase(loadSettings.rejected, (state) => {
        state.isLoading = false;
      })
      .addCase(updateSettings.fulfilled, (state, action) => {
        state.settings = action.payload;
      })
      .addCase(deleteLayout.fulfilled, (state, action) => {
        if (state.settings.mainLayoutId === action.payload) {
          state.settings.mainLayoutId = undefined;
        }
        if (state.settings.gameLayoutId === action.payload) {
          state.settings.gameLayoutId = undefined;
        }
        if (state.settings.loadingAppMode && action.payload === state.settings.mainLayoutId) {
          state.settings.loadingAppMode = false;
        }
      });
  },
});

export const { markStartupFullscreenApplied, setActiveSubPage } = settingsSlice.actions;
export const settingsReducer = settingsSlice.reducer;
