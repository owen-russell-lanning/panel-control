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
  showLayout,
} from "./store";
import { ColorPickerPanel } from "./components/ColorPickerPanel";
import { DashboardPage, LayoutEditorPage, LayoutsPage, SettingsPage, StaticPageHost } from "./pages";
import { AppMetrics, AppPage, CurrentGame, SystemMetrics } from "./types";
import { DEFAULT_HIGHLIGHT_COLOR, hexToRgbTriplet } from "./utils/color.util";
import { MIN_SYSTEM_INFO_POLL_SECONDS, clampSegmentBackgroundOpacity } from "./utils/settings.util";

export function App(): React.JSX.Element {
  const dispatch = useAppDispatch();
  const latestMetricsRef = useRef<SystemMetrics | undefined>(undefined);
  const hasReceivedInitialMetricsRef = useRef(false);
  const latestAppMetricsRef = useRef<AppMetrics | undefined>(undefined);
  const hasReceivedInitialAppMetricsRef = useRef(false);
  const loadingSessionStartedRef = useRef(false);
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
  const desktopBackground = useAppSelector(
    (state) => state.ui.desktopBackground
  );
  const segmentBackgroundOpacity = useAppSelector(
    (state) => state.settings.settings.theme?.segmentBackgroundOpacity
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
      if (!hasReceivedInitialMetricsRef.current) {
        hasReceivedInitialMetricsRef.current = true;
        dispatch(setSystemMetrics(metrics));
      }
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
    if (!currentGameAppId) {
      dispatch(setCurrentGameBackgroundArtwork(null));
      return;
    }
    if (!window.panel) {
      return;
    }
    void window.panel.game.getBackgroundArtwork(currentGameAppId).then(
      (artwork) => {
        dispatch(
          setCurrentGameBackgroundArtwork({
            appId: currentGameAppId,
            artwork,
          })
        );
      },
      (error: unknown) => {
        console.error("Failed to get current game background artwork:", error);
      }
    );
  }, [currentGameAppId, dispatch]);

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

      if (gameIsRunning && !wasGameRunning && loadingAppMode && !loadingSessionStartedRef.current) {
        // Game just started - show loading screen and set timeout to hide after 3 seconds
        loadingSessionStartedRef.current = true;
        dispatch(setLoadingAppModeActive(true));
        if (timeoutId) {
          clearTimeout(timeoutId);
          dispatch(clearLoadingAppModeTimeout());
        }
        const newTimeout = setTimeout(() => {
          if (!active) return;
          dispatch(clearLoadingAppModeTimeout());
          dispatch(setLoadingAppModeActive(false));
          // Navigate to game layout after loading screen hides
          if (
            gameLayoutId &&
            gameLayoutId !== mainLayoutId &&
            dashboardLayoutId !== gameLayoutId
          ) {
            dispatch(showLayout(gameLayoutId));
          }
        }, 3_000);
        timeoutId = newTimeout;
      }

      // Reset session when game transitions from running to not running
      if (wasGameRunning && !gameIsRunning) {
        loadingSessionStartedRef.current = false;
      }

      // Hide loading screen when game ends
      if (!gameIsRunning && loadingAppModeActive) {
        if (timeoutId) {
          clearTimeout(timeoutId);
          timeoutId = null;
        }
        dispatch(clearLoadingAppModeTimeout());
        dispatch(setLoadingAppModeActive(false));
        // Navigate back to main layout when game ends
        if (
          gameLayoutId &&
          dashboardLayoutId === gameLayoutId &&
          mainLayoutId
        ) {
          dispatch(showLayout(mainLayoutId));
        }
      }

      lastKnownGame = game;
    };

    const unsubscribe = window.panel.game.onCurrent(onCurrent);

    void window.panel.game.getCurrent().then(
      (currentGame) => {
        if (active) {
          onCurrent(currentGame);
        }
      },
      (error: unknown) => {
        console.error("Failed to get current game:", error);
      }
    );

    return () => {
      active = false;
      unsubscribe();
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    };
  }, [dispatch, loadingAppMode]);

  useEffect(() => {
    if (!window.panel) {
      return;
    }
    let active = true;
    const unsubscribe = window.panel.music.onCurrent((track) => {
      dispatch(setCurrentTrack(track));
    });
    void window.panel.music.getCurrent().then(
      (track) => {
        if (active) {
          dispatch(setCurrentTrack(track));
        }
      },
      (error: unknown) => {
        console.error("Failed to get current music track:", error);
      }
    );
    return () => {
      active = false;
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
    const interval = setInterval(() => {
      const metrics = latestMetricsRef.current;
      if (metrics) {
        dispatch(setSystemMetrics(metrics));
      }
      const appMetrics = latestAppMetricsRef.current;
      if (appMetrics) {
        dispatch(setAppMetrics(appMetrics));
      }
    }, MIN_SYSTEM_INFO_POLL_SECONDS * 1000);
    return () => clearInterval(interval);
  }, [dispatch]);

  useEffect(() => {
    const color = highlightColor ?? DEFAULT_HIGHLIGHT_COLOR;
    document.documentElement.style.setProperty("--bs-primary", color);
    document.documentElement.style.setProperty(
      "--bs-primary-rgb",
      hexToRgbTriplet(color)
    );
  }, [highlightColor]);

  useEffect(() => {
    document.documentElement.style.setProperty(
      "--segment-background-opacity",
      String(clampSegmentBackgroundOpacity(segmentBackgroundOpacity) / 100)
    );
  }, [segmentBackgroundOpacity]);

  return (
    <div className="vh-100 vw-100 position-relative overflow-hidden d-flex flex-column">
      <div
        className={`position-fixed top-0 start-0 w-100 h-100 side-menu-backdrop ${
          isMenuOpen ? "open" : ""
        }`}
        onClick={() => dispatch(closeMenu())}
      />

      <aside
        className={`position-fixed top-0 start-0 h-100 side-menu d-flex flex-column p-3 ${
          isMenuOpen ? "open" : ""
        }`}
        aria-hidden={!isMenuOpen}
      >
        <div className="d-flex align-items-center justify-content-end mb-3">
          <button
            type="button"
            className="icon-btn"
            aria-label="Close menu"
            onClick={() => dispatch(closeMenu())}
          >
            <XLg size={16} />
          </button>
        </div>

        <nav className="d-flex flex-column gap-1">
          <button
            type="button"
            className={`menu-item-btn ${currentPage === AppPage.Dashboard ? "active" : ""}`}
            onClick={() => dispatch(setCurrentPage(AppPage.Dashboard))}
          >
            <Speedometer2 size={18} />
            <span>Dashboard</span>
          </button>

          <button
            type="button"
            className={`menu-item-btn ${currentPage === AppPage.Layouts ? "active" : ""}`}
            onClick={() => dispatch(setCurrentPage(AppPage.Layouts))}
          >
            <Grid size={18} />
            <span>Layouts</span>
          </button>

          <button
            type="button"
            className={`menu-item-btn ${currentPage === AppPage.Settings ? "active" : ""}`}
            onClick={() => dispatch(setCurrentPage(AppPage.Settings))}
          >
            <Gear size={18} />
            <span>Settings</span>
          </button>
        </nav>
      </aside>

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
