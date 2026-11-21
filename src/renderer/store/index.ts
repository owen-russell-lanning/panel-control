import { configureStore } from "@reduxjs/toolkit";
import { uiReducer } from "./ui.slice";
import { settingsReducer } from "./settings.slice";
import { displaysReducer } from "./displays.slice";
import { layoutsReducer } from "./layouts.slice";
import { systemReducer } from "./system.slice";
import { appReducer } from "./app.slice";
import { gameReducer } from "./game.slice";
import { musicReducer } from "./music.slice";
import { musicListenerMiddleware } from "./music.listener";

export const store = configureStore({
  reducer: {
    ui: uiReducer,
    settings: settingsReducer,
    displays: displaysReducer,
    layouts: layoutsReducer,
    system: systemReducer,
    app: appReducer,
    game: gameReducer,
    music: musicReducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().prepend(musicListenerMiddleware.middleware),
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
export type AppStore = typeof store;
export * from "./ui.slice";
export * from "./settings.slice";
export * from "./displays.slice";
export * from "./layouts.slice";
export * from "./system.slice";
export * from "./app.slice";
export * from "./game.slice";
export * from "./music.slice";
export * from "./system.context";
