import { createAsyncThunk, createSlice, PayloadAction } from "@reduxjs/toolkit";
import { AppPage, StaticPageId } from "../../shared/types";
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
  suppressDashboardLayoutEnter: boolean;
  isDashboardFullscreen: boolean;
  musicArtworkTransition: {
    layoutId: string;
    artworkUrl: string;
    source: {
      left: number;
      top: number;
      width: number;
      height: number;
      borderRadius: string;
    };
  } | null;
  desktopBackground: string | null;
  themeBackground: string | null;
  loadingAppModeActive: boolean;
  loadingAppModeTimeout: NodeJS.Timeout | null;
  loadingAppModeFadingOut: boolean;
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
  suppressDashboardLayoutEnter: false,
  isDashboardFullscreen: false,
  musicArtworkTransition: null,
  desktopBackground: null,
  themeBackground: null,
  loadingAppModeActive: false,
  loadingAppModeTimeout: null,
  loadingAppModeFadingOut: false,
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

export const loadThemeBackground = createAsyncThunk(
  "ui/loadThemeBackground",
  async () => {
    if (!window.panel?.themeBackground) {
      return null;
    }
    return await window.panel.themeBackground.get();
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
    setDashboardFullscreen: (state, action: PayloadAction<boolean>) => {
      state.isDashboardFullscreen = action.payload;
    },
    toggleMenu: (state) => {
      state.isMenuOpen = !state.isMenuOpen;
    },
    setCurrentPage: (state, action: PayloadAction<AppPage>) => {
      state.currentPage = action.payload;
      state.dashboardLayoutTransition = null;
      state.suppressDashboardLayoutEnter = false;
      state.musicArtworkTransition = null;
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
      state.suppressDashboardLayoutEnter = false;
      state.musicArtworkTransition = null;
      state.currentPage = AppPage.Dashboard;
      state.staticPageId = null;
      state.staticPageHistory = [];
      state.isMenuOpen = false;
      state.isColorPickerOpen = false;
    },
    showLayoutWithMusicArtwork: (
      state,
      action: PayloadAction<{
        layoutId: string;
        artworkUrl: string;
        source: {
          left: number;
          top: number;
          width: number;
          height: number;
          borderRadius: string;
        };
      }>
    ) => {
      if (state.dashboardLayoutId === action.payload.layoutId) {
        return;
      }
      state.dashboardLayoutHistory.push(state.dashboardLayoutId);
      state.dashboardLayoutId = action.payload.layoutId;
      state.dashboardLayoutTransition = "forward";
      state.suppressDashboardLayoutEnter = true;
      state.musicArtworkTransition = action.payload;
      state.currentPage = AppPage.Dashboard;
      state.staticPageId = null;
      state.staticPageHistory = [];
      state.isMenuOpen = false;
      state.isColorPickerOpen = false;
    },
    clearMusicArtworkTransition: (state) => {
      state.musicArtworkTransition = null;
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
      state.suppressDashboardLayoutEnter = false;
      state.musicArtworkTransition = null;
      state.currentPage = AppPage.Dashboard;
      state.isMenuOpen = false;
      state.isColorPickerOpen = false;
    },
    closeStaticPage: (state) => {
      state.staticPageId = state.staticPageHistory.pop() ?? null;
      state.dashboardLayoutTransition = null;
      state.musicArtworkTransition = null;
    },
    goBackLayout: (state) => {
      state.dashboardLayoutId = state.dashboardLayoutHistory.pop() ?? null;
      state.dashboardLayoutTransition = "back";
      state.suppressDashboardLayoutEnter = false;
      state.musicArtworkTransition = null;
    },
    goBackLayoutWithMusicArtwork: (
      state,
      action: PayloadAction<{
        artworkUrl: string;
        source: {
          left: number;
          top: number;
          width: number;
          height: number;
          borderRadius: string;
        };
      }>
    ) => {
      const previousLayoutId = state.dashboardLayoutHistory.pop() ?? null;
      state.dashboardLayoutId = previousLayoutId;
      state.dashboardLayoutTransition = "back";
      state.suppressDashboardLayoutEnter = true;
      state.musicArtworkTransition = {
        layoutId: previousLayoutId ?? "",
        ...action.payload,
      };
    },
    setDesktopBackground: (state, action: PayloadAction<string | null>) => {
      state.desktopBackground = action.payload;
    },
    setThemeBackground: (state, action: PayloadAction<string | null>) => {
      state.themeBackground = action.payload;
    },
    setLoadingAppModeActive: (state, action: PayloadAction<boolean>) => {
      state.loadingAppModeActive = action.payload;
    },
    setLoadingAppModeFadingOut: (state, action: PayloadAction<boolean>) => {
      state.loadingAppModeFadingOut = action.payload;
    },
    clearLoadingAppModeTimeout: (state) => {
      if (state.loadingAppModeTimeout) {
        clearTimeout(state.loadingAppModeTimeout);
        state.loadingAppModeTimeout = null;
      }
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
      .addCase(loadThemeBackground.fulfilled, (state, action) => {
        state.themeBackground = action.payload;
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
  setDashboardFullscreen,
  toggleMenu,
  setCurrentPage,
  openColorPicker,
  closeColorPicker,
  showLayout,
  showLayoutWithMusicArtwork,
  clearMusicArtworkTransition,
  goBackLayout,
  goBackLayoutWithMusicArtwork,
  openStaticPage,
  closeStaticPage,
  setDesktopBackground,
  setThemeBackground,
  setLoadingAppModeActive,
  setLoadingAppModeFadingOut,
  clearLoadingAppModeTimeout,
} = uiSlice.actions;
export const uiReducer = uiSlice.reducer;
