import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import { AppPage } from "../types";

interface UiState {
  isMenuOpen: boolean;
  currentPage: AppPage;
}

const initialState: UiState = {
  isMenuOpen: false,
  currentPage: AppPage.Dashboard,
};

export const uiSlice = createSlice({
  name: "ui",
  initialState,
  reducers: {
    openMenu: (state) => {
      state.isMenuOpen = true;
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
    },
  },
});

export const { openMenu, closeMenu, toggleMenu, setCurrentPage } = uiSlice.actions;
export const uiReducer = uiSlice.reducer;
