import { useEffect, useRef } from "react";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import {
  setCurrentGame,
  setLoadingAppModeActive,
  clearLoadingAppModeTimeout,
  setLoadingAppModeFadingOut,
  showLayout,
} from "../store";
import { CurrentGame } from "../../shared/types";

const LOADING_FADE_DELAY_MS = 3_000;
const LAYOUT_SWITCH_DELAY_MS = 1_000;

export function useLoadingAppMode(): void {
  const dispatch = useAppDispatch();
  const loadingAppMode = useAppSelector(
    (state) => state.settings.settings.loadingAppMode
  );
  const loadingAppModeActive = useAppSelector(
    (state) => state.ui.loadingAppModeActive
  );
  const mainLayoutId = useAppSelector(
    (state) => state.settings.settings.mainLayoutId
  );
  const gameLayoutId = useAppSelector(
    (state) => state.settings.settings.gameLayoutId
  );
  const dashboardLayoutId = useAppSelector(
    (state) => state.ui.dashboardLayoutId
  );

  const loadingSessionStartedRef = useRef(false);

  useEffect(() => {
    if (!window.panel) {
      return;
    }

    let active = true;
    let timeoutId: NodeJS.Timeout | null = null;
    let initialized = false;
    let lastKnownGame: CurrentGame | null = null;

    const clearPendingTimeout = (): void => {
      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = null;
        dispatch(clearLoadingAppModeTimeout());
      }
    };

    const startLoadingSession = (): void => {
      loadingSessionStartedRef.current = true;
      dispatch(setLoadingAppModeActive(true));
      clearPendingTimeout();

      timeoutId = setTimeout(() => {
        if (!active) return;
        dispatch(setLoadingAppModeFadingOut(true));

        setTimeout(() => {
          if (!active) return;
          dispatch(clearLoadingAppModeTimeout());
          dispatch(setLoadingAppModeActive(false));
          dispatch(setLoadingAppModeFadingOut(false));

          if (
            gameLayoutId &&
            gameLayoutId !== mainLayoutId &&
            dashboardLayoutId !== gameLayoutId
          ) {
            dispatch(showLayout(gameLayoutId));
          }
        }, LAYOUT_SWITCH_DELAY_MS);
      }, LOADING_FADE_DELAY_MS);
    };

    const endLoadingSession = (): void => {
      loadingSessionStartedRef.current = false;
    };

    const fadeOutLoadingMode = (): void => {
      clearPendingTimeout();
      dispatch(setLoadingAppModeFadingOut(true));

      setTimeout(() => {
        if (!active) return;
        dispatch(clearLoadingAppModeTimeout());
        dispatch(setLoadingAppModeActive(false));
        dispatch(setLoadingAppModeFadingOut(false));

        if (
          gameLayoutId &&
          dashboardLayoutId === gameLayoutId &&
          mainLayoutId
        ) {
          dispatch(showLayout(mainLayoutId));
        }
      }, LAYOUT_SWITCH_DELAY_MS);
    };

    const onCurrent = (game: CurrentGame | null): void => {
      dispatch(setCurrentGame(game));

      if (!initialized) {
        initialized = true;
        lastKnownGame = game;
        return;
      }

      const gameIsRunning = game && game.steamGame;
      const wasGameRunning = lastKnownGame && lastKnownGame.steamGame;

      if (gameIsRunning && !wasGameRunning && loadingAppMode) {
        startLoadingSession();
      }

      if (wasGameRunning && !gameIsRunning) {
        endLoadingSession();
      }

      if (!gameIsRunning && loadingAppModeActive) {
        fadeOutLoadingMode();
      }

      lastKnownGame = game;
    };

    const unsubscribe = window.panel.game.onCurrent(onCurrent);

    void window.panel.game.getCurrent().then((currentGame) => {
      if (active) {
        onCurrent(currentGame);
      }
    }, (error: unknown) => {
      console.error("Failed to get current game:", error);
    });

    return () => {
      active = false;
      clearPendingTimeout();
      unsubscribe();
    };
  }, [
    dispatch,
    loadingAppMode,
    loadingAppModeActive,
    mainLayoutId,
    gameLayoutId,
    dashboardLayoutId,
  ]);
}
