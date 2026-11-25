import React, { useEffect, useRef } from "react";
import { Gear, Grid, Speedometer2, XLg } from "react-bootstrap-icons";
import { useAppDispatch, useAppSelector } from "./store/hooks";
import {
  closeMenu,
  loadDesktopBackground,
  loadSettings,
  setCurrentPage,
  setAppMetrics,
  setCurrentGame,
  setCurrentGameBackgroundArtwork,
  setCurrentTrack,
  setDesktopBackground,
  setSystemMetrics,
  setLoadingAppModeActive,
  clearLoadingAppModeTimeout,
  setLoadingAppModeFadingOut,
  showLayout,
} from "./store";
import { ColorPickerPanel } from "./components/ColorPickerPanel";
import { SideMenu } from "./components/SideMenu";
import { DashboardPage, LayoutEditorPage, LayoutsPage, SettingsPage, StaticPageHost } from "./pages";
import { AppMetrics, AppPage, CurrentGame, SystemMetrics, StaticPageId } from "../shared/types";
import { DEFAULT_HIGHLIGHT_COLOR, hexToRgbTriplet } from "../shared/utils/color.util";
import { getGameIdentifier } from "../shared/utils/game-identifier.util";
import {
  DEFAULT_SEGMENT_BACKGROUND_OPACITY,
  DEFAULT_SEGMENT_OUTLINE_THICKNESS,
  DEFAULT_FONT_FAMILY,
  MIN_SYSTEM_INFO_POLL_SECONDS,
  clampSegmentBackgroundOpacity,
} from "../shared/utils/settings.util";
import { startMusicListener } from "./store/music.listener";
import { store } from "./store";
import { useWindowFocus } from "./hooks/use-window-focus";

export function App(): React.JSX.Element {
  useWindowFocus();
  const dispatch = useAppDispatch();

  const getHighlightColorFromImage = async (imageUrl: string): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = Math.min(img.width, 200);
        canvas.height = Math.min(img.height, 200);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve("#ffffff");
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imageData.data;

        const colorCount: Record<string, number> = {};
        for (let i = 0; i < data.length; i += 40) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];
          if (a > 100 && r > 30 && g > 30 && b > 30) {
            const key = r + "," + g + "," + b;
            colorCount[key] = (colorCount[key] || 0) + 1;
          }
        }

        let maxCount = 0;
        let dominantColor = "#ffffff";
        for (const [color, count] of Object.entries(colorCount)) {
          if (count > maxCount) {
            maxCount = count;
            dominantColor = "rgb(" + color + ")";
          }
        }

        resolve(dominantColor);
      };
      img.src = imageUrl;
    });
  };

  const latestMetricsRef = useRef<SystemMetrics | undefined>(undefined);
  const hasReceivedInitialMetricsRef = useRef(false);
  const latestAppMetricsRef = useRef<AppMetrics | undefined>(undefined);
  const hasReceivedInitialAppMetricsRef = useRef(false);
  const loadingSessionStartedRef = useRef(false);
  const loadingArtworkRef = useRef<HTMLImageElement>(null);
  const highlightColorRef = useRef<string>("#ffffff");
  const isMenuOpen = useAppSelector((state) => state.ui.isMenuOpen);
  const currentPage = useAppSelector((state) => state.ui.currentPage);
  const staticPageId = useAppSelector((state) => state.ui.staticPageId);
  const editingLayoutId = useAppSelector(
    (state) => state.layouts.editingLayoutId
  );
  const isEditingLayout = useAppSelector(
    (state) => state.layouts.isEditingLayout
  );
  const activeSubPageId = useAppSelector(
    (state) => state.settings.activeSubPageId
  );
  const currentGameAppId = useAppSelector(
    (state) => state.game.currentGame?.steamGame?.appId
  );
  const isColorPickerOpen = useAppSelector((state) => state.ui.isColorPickerOpen);
  const highlightColor = useAppSelector(
    (state) => state.settings.settings.theme?.highlightColor
  );
  const useDesktopBackground = useAppSelector(
    (state) => state.settings.settings.theme?.useDesktopBackground
  );
  const desktopBackground = useAppSelector((state) => state.ui.desktopBackground);
  const segmentBackgroundOpacity = useAppSelector(
    (state) => state.settings.settings.theme?.segmentBackgroundOpacity
  );
  const segmentOutlineThickness = useAppSelector(
    (state) => state.settings.settings.theme?.segmentOutlineThickness
  );
  const fontFamily = useAppSelector(
    (state) => state.settings.settings.theme?.fontFamily
  );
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
  const loadingAppModeFadingOut = useAppSelector(
    (state) => state.ui.loadingAppModeFadingOut
  );
  const pageTransitionKey = staticPageId
    ? `static:${staticPageId}`
    : currentPage === AppPage.Dashboard
      ? "dashboard"
      : currentPage === AppPage.Layouts && isEditingLayout
        ? `layout-editor:${editingLayoutId ?? "new"}`
        : currentPage === AppPage.Settings
          ? `settings:${activeSubPageId ?? "main"}`
          : currentPage;

  useEffect(() => {
    dispatch(loadSettings());
  }, [dispatch]);

  useEffect(() => {
    const unsubscribe = startMusicListener(dispatch, store.getState);
    return () => unsubscribe?.();
  }, [dispatch]);

  useEffect(() => {
    const color = highlightColor ?? DEFAULT_HIGHLIGHT_COLOR;
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty("--bs-primary", color);
    rootStyle.setProperty("--bs-primary-rgb", hexToRgbTriplet(color));
    rootStyle.setProperty("--theme-highlight-color", color);
  }, [highlightColor]);

  useEffect(() => {
    const opacity = (segmentBackgroundOpacity ?? DEFAULT_SEGMENT_BACKGROUND_OPACITY) / 100;
    document.documentElement.style.setProperty(
      "--segment-background-opacity",
      String(opacity)
    );
  }, [segmentBackgroundOpacity]);

  useEffect(() => {
    const thickness = segmentOutlineThickness ?? DEFAULT_SEGMENT_OUTLINE_THICKNESS;
    document.documentElement.style.setProperty(
      "--segment-outline-thickness",
      `${thickness}px`
    );
  }, [segmentOutlineThickness]);

  useEffect(() => {
    const font = fontFamily ?? DEFAULT_FONT_FAMILY;
    document.documentElement.style.setProperty("--font-family", font);
  }, [fontFamily]);

  useEffect(() => {
    if (!useDesktopBackground) {
      dispatch(setDesktopBackground(null));
      return;
    }
    if (desktopBackground || !window.panel?.desktopBackground) {
      return;
    }

    let active = true;
    const refreshBackground = (): void => {
      void dispatch(loadDesktopBackground())
        .unwrap()
        .catch((error: unknown) => {
          if (active) {
            console.warn("Failed to load desktop background:", error);
          }
        });
    };
    refreshBackground();
    const retryTimer = window.setInterval(refreshBackground, 10_000);
    return () => {
      active = false;
      window.clearInterval(retryTimer);
    };
  }, [desktopBackground, dispatch, useDesktopBackground]);

  useEffect(() => {
    if (!window.panel) {
      return;
    }
    let active = true;
    const unsubscribe = window.panel.system.onMetrics((metrics) => {
      latestMetricsRef.current = metrics;
      dispatch(setSystemMetrics(metrics));
    });
    void window.panel.system.getMetrics().then((metrics) => {
      if (active && !hasReceivedInitialMetricsRef.current) {
        hasReceivedInitialMetricsRef.current = true;
        latestMetricsRef.current = metrics;
        dispatch(setSystemMetrics(metrics));
      }
    });
    return () => {
      active = false;
      latestMetricsRef.current = undefined;
      hasReceivedInitialMetricsRef.current = false;
      unsubscribe();
    };
  }, [dispatch]);

  useEffect(() => {
    if (!window.panel) {
      return;
    }
    let active = true;
    const unsubscribe = window.panel.app.onMetrics((metrics) => {
      latestAppMetricsRef.current = metrics;
      if (!hasReceivedInitialAppMetricsRef.current) {
        hasReceivedInitialAppMetricsRef.current = true;
        dispatch(setAppMetrics(metrics));
      }
    });
    void window.panel.app.getMetrics().then((metrics) => {
      if (active && !hasReceivedInitialAppMetricsRef.current) {
        hasReceivedInitialAppMetricsRef.current = true;
        latestAppMetricsRef.current = metrics;
        dispatch(setAppMetrics(metrics));
      }
    });
    return () => {
      active = false;
      latestAppMetricsRef.current = undefined;
      hasReceivedInitialAppMetricsRef.current = false;
      unsubscribe();
    };
  }, [dispatch]);

  useEffect(() => {
    if (!window.panel) {
      return;
    }
    let active = true;
    let timeoutId: NodeJS.Timeout | null = null;
    let initialized = false;
    let lastKnownGame: CurrentGame | null = null;

    const onCurrent = (game: CurrentGame | null) => {
      dispatch(setCurrentGame(game));

      if (!initialized) {
        initialized = true;
        lastKnownGame = game;
        return;
      }

      const gameIsRunning = game && game.steamGame;
      const wasGameRunning = lastKnownGame && lastKnownGame.steamGame;

      if (
        gameIsRunning &&
        !wasGameRunning &&
        loadingAppMode &&
        !loadingSessionStartedRef.current
      ) {
        loadingSessionStartedRef.current = true;
        dispatch(setLoadingAppModeActive(true));
        if (timeoutId) {
          clearTimeout(timeoutId);
          dispatch(clearLoadingAppModeTimeout());
        }
        const newTimeout = setTimeout(() => {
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
          }, 1_000);
        }, 3_000);
        timeoutId = newTimeout;
      }

      if (wasGameRunning && !gameIsRunning) {
        loadingSessionStartedRef.current = false;
      }

      if (!gameIsRunning && loadingAppModeActive) {
        if (timeoutId) {
          clearTimeout(timeoutId);
          timeoutId = null;
        }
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
        }, 1_000);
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
      unsubscribe();
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    };
  }, [dispatch, loadingAppMode]);

  useEffect(() => {
    if (!window.panel?.game) {
      return;
    }
    let active = true;
    let lastAppId: string | null = null;

    const unsubscribe = window.panel.game.onCurrent((game) => {
      const appId = getGameIdentifier(game);
      if (appId && appId !== lastAppId && loadingAppMode) {
        lastAppId = appId;
        void window.panel?.game.getBackgroundArtwork(appId).then((artwork) => {
          if (active) {
            dispatch(setCurrentGameBackgroundArtwork({ appId, artwork }));
          }
        });
      } else if (!appId) {
        lastAppId = null;
      }
    });

    void window.panel.game.getCurrent().then((game) => {
      const appId = getGameIdentifier(game);
      if (active && appId && loadingAppMode) {
        lastAppId = appId;
        void window.panel?.game.getBackgroundArtwork(appId).then((artwork) => {
          if (active) {
            dispatch(setCurrentGameBackgroundArtwork({ appId, artwork }));
          }
        });
      }
    }, (error: unknown) => {
      console.error("Failed to get current game for artwork:", error);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [dispatch, loadingAppMode]);

  return (
    <div className="vh-100 vw-100 position-relative overflow-hidden d-flex flex-column">
      {isMenuOpen && <SideMenu />}

      <main className="app-main-scrollbar-hidden flex-grow-1 overflow-auto">
        <div key={pageTransitionKey} className="app-page-transition">
          {staticPageId ? (
            <StaticPageHost pageId={staticPageId} />
          ) : currentPage === AppPage.Dashboard ? (
            <DashboardPage />
          ) : currentPage === AppPage.Layouts ? (
            isEditingLayout ? <LayoutEditorPage /> : <LayoutsPage />
          ) : currentPage === AppPage.Settings ? (
            <SettingsPage />
          ) : null}
        </div>
      </main>

      {isColorPickerOpen && <ColorPickerPanel />}
    </div>
  );
}