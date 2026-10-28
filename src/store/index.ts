import { configureStore } from "@reduxjs/toolkit";
import { uiReducer } from "./ui.slice";
import { settingsReducer } from "./settings.slice";
import { displaysReducer } from "./displays.slice";
import { layoutsReducer } from "./layouts.slice";

export const store = configureStore({
  reducer: {
    ui: uiReducer,
    settings: settingsReducer,
    displays: displaysReducer,
    layouts: layoutsReducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
export * from "./ui.slice";
export * from "./settings.slice";
export * from "./displays.slice";
export * from "./layouts.slice";
