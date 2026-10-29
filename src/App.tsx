import React, { useEffect, useRef } from "react";
import { Gear, Grid, Speedometer2, XLg } from "react-bootstrap-icons";
import { useAppDispatch, useAppSelector } from "./store/hooks";
import { closeMenu, loadSettings, setCurrentPage, setSystemMetrics } from "./store";
import {
  DashboardPage,
  LayoutEditorPage,
  LayoutsPage,
  SettingsPage,
} from "./pages";
import { ColorPickerPanel } from "./components/ColorPickerPanel";
import { AppPage, SystemMetrics } from "./types";
import { DEFAULT_HIGHLIGHT_COLOR, hexToRgbTriplet } from "./utils/color.util";
import { clampRefreshSeconds } from "./utils/settings.util";

export function App(): React.JSX.Element {
  const dispatch = useAppDispatch();
  const latestMetricsRef = useRef<SystemMetrics | undefined>(undefined);
  const hasReceivedInitialMetricsRef = useRef(false);
  const isMenuOpen = useAppSelector((state) => state.ui.isMenuOpen);
  const currentPage = useAppSelector((state) => state.ui.currentPage);
  const isColorPickerOpen = useAppSelector((state) => state.ui.isColorPickerOpen);
  const isEditingLayout = useAppSelector(
    (state) => state.layouts.isEditingLayout
  );
  const highlightColor = useAppSelector(
    (state) => state.settings.settings.theme?.highlightColor
  );
  const refreshSeconds = useAppSelector((state) =>
    clampRefreshSeconds(state.settings.settings.refreshSeconds)
  );

  useEffect(() => {
    dispatch(loadSettings());
  }, [dispatch]);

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
    const interval = setInterval(() => {
      const metrics = latestMetricsRef.current;
      if (metrics) {
        dispatch(setSystemMetrics(metrics));
      }
    }, refreshSeconds * 1000);
    return () => clearInterval(interval);
  }, [dispatch, refreshSeconds]);

  useEffect(() => {
    const color = highlightColor ?? DEFAULT_HIGHLIGHT_COLOR;
    document.documentElement.style.setProperty("--bs-primary", color);
    document.documentElement.style.setProperty(
      "--bs-primary-rgb",
      hexToRgbTriplet(color)
    );
  }, [highlightColor]);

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

      <main className="flex-grow-1 overflow-auto">
        {currentPage === AppPage.Dashboard && <DashboardPage />}
        {currentPage === AppPage.Layouts &&
          (isEditingLayout ? <LayoutEditorPage /> : <LayoutsPage />)}
        {currentPage === AppPage.Settings && <SettingsPage />}
      </main>

      {isColorPickerOpen && <ColorPickerPanel />}
    </div>
  );
}
