import { createAsyncThunk, createSlice, PayloadAction } from "@reduxjs/toolkit";
import { AppPage, StaticPageId } from "../types";
import { deleteLayout } from "./layouts.slice";
import { setActiveSubPage } from "./settings.slice";

interface UiState {
  isMenuOpen: boolean;
  currentPage: AppPage;
  staticPageId: StaticPageId | null;
  staticPageHistory: StaticPageId[];
  isColorPickerOpen: boolean;
  dashboardLayoutId: string | null;
  dashboardLayoutHistory: Array<string | null>;
  dashboardLayoutTransition: "forward" | "back" | null;
  desktopBackground: string | null;
}

const initialState: UiState = {
  isMenuOpen: false,
  currentPage: AppPage.Dashboard,
  staticPageId: null,
  staticPageHistory: [],
  isColorPickerOpen: false,
  dashboardLayoutId: null,
  dashboardLayoutHistory: [],
  dashboardLayoutTransition: null,
  desktopBackground: null,
};

export const loadDesktopBackground = createAsyncThunk(
  "ui/loadDesktopBackground",
  async () => {
    if (!window.panel?.desktopBackground) {
      return null;
    }
    return await window.panel.desktopBackground.get();
  }
);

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
      state.dashboardLayoutTransition = null;
      state.staticPageId = null;
      state.staticPageHistory = [];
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
      state.dashboardLayoutTransition = "forward";
      state.currentPage = AppPage.Dashboard;
      state.staticPageId = null;
      state.staticPageHistory = [];
      state.isMenuOpen = false;
      state.isColorPickerOpen = false;
    },
    openStaticPage: (state, action: PayloadAction<StaticPageId>) => {
      if (state.staticPageId === action.payload) {
        return;
      }
      if (state.staticPageId) {
        state.staticPageHistory.push(state.staticPageId);
      }
      state.staticPageId = action.payload;
      state.dashboardLayoutTransition = null;
      state.currentPage = AppPage.Dashboard;
      state.isMenuOpen = false;
      state.isColorPickerOpen = false;
    },
    closeStaticPage: (state) => {
      state.staticPageId = state.staticPageHistory.pop() ?? null;
      state.dashboardLayoutTransition = null;
    },
    goBackLayout: (state) => {
      state.dashboardLayoutId = state.dashboardLayoutHistory.pop() ?? null;
      state.dashboardLayoutTransition = "back";
    },
    setDesktopBackground: (state, action: PayloadAction<string | null>) => {
      state.desktopBackground = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(setActiveSubPage, (state) => {
        state.isColorPickerOpen = false;
      })
      .addCase(loadDesktopBackground.fulfilled, (state, action) => {
        state.desktopBackground = action.payload;
      })
      .addCase(deleteLayout.fulfilled, (state, action) => {
        if (state.dashboardLayoutId === action.payload) {
          state.dashboardLayoutId = null;
        }
        state.dashboardLayoutHistory = state.dashboardLayoutHistory.map(
          (layoutId) => (layoutId === action.payload ? null : layoutId)
        );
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
  openStaticPage,
  closeStaticPage,
  setDesktopBackground,
} = uiSlice.actions;
export const uiReducer = uiSlice.reducer;
