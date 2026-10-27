import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import { AppPage } from "../types";
import { setActiveSubPage } from "./settings.slice";

interface UiState {
  isMenuOpen: boolean;
  currentPage: AppPage;
  isColorPickerOpen: boolean;
}

const initialState: UiState = {
  isMenuOpen: false,
  currentPage: AppPage.Dashboard,
  isColorPickerOpen: false,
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
} = uiSlice.actions;
export const uiReducer = uiSlice.reducer;
