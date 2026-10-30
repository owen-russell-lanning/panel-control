import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import { AppPage } from "../types";
import { setActiveSubPage } from "./settings.slice";

interface UiState {
  isMenuOpen: boolean;
  currentPage: AppPage;
  isColorPickerOpen: boolean;
  dashboardLayoutId: string | null;
  dashboardLayoutHistory: Array<string | null>;
}

const initialState: UiState = {
  isMenuOpen: false,
  currentPage: AppPage.Dashboard,
  isColorPickerOpen: false,
  dashboardLayoutId: null,
  dashboardLayoutHistory: [],
};

export const uiSlice = createSlice({
  name: "ui",
  initialState,
  reducers: {
    openMenu: (state) => {
      state.isMenuOpen = true;
      state.isColorPickerOpen = false;
    },
    closeMenu: (state) => {
      state.isMenuOpen = false;
    },
    toggleMenu: (state) => {
      state.isMenuOpen = !state.isMenuOpen;
    },
    setCurrentPage: (state, action: PayloadAction<AppPage>) => {
      state.currentPage = action.payload;
      state.isMenuOpen = false;
      state.isColorPickerOpen = false;
    },
    openColorPicker: (state) => {
      state.isColorPickerOpen = true;
    },
    closeColorPicker: (state) => {
      state.isColorPickerOpen = false;
    },
    showLayout: (state, action: PayloadAction<string>) => {
      if (state.dashboardLayoutId === action.payload) {
        return;
      }
      state.dashboardLayoutHistory.push(state.dashboardLayoutId);
      state.dashboardLayoutId = action.payload;
      state.currentPage = AppPage.Dashboard;
      state.isMenuOpen = false;
      state.isColorPickerOpen = false;
    },
    goBackLayout: (state) => {
      state.dashboardLayoutId = state.dashboardLayoutHistory.pop() ?? null;
    },
  },
  extraReducers: (builder) => {
    builder.addCase(setActiveSubPage, (state) => {
      state.isColorPickerOpen = false;
    });
  },
});

export const {
  openMenu,
  closeMenu,
  toggleMenu,
  setCurrentPage,
  openColorPicker,
  closeColorPicker,
  showLayout,
  goBackLayout,
} = uiSlice.actions;
export const uiReducer = uiSlice.reducer;
