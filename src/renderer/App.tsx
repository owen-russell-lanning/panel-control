import React from "react";
import { useAppSelector } from "./store/hooks";
import { ColorPickerPanel } from "./components/ColorPickerPanel";
import { SideMenu } from "./components/SideMenu";
import { DashboardPage, LayoutEditorPage, LayoutsPage, SettingsPage, StaticPageHost } from "./pages";
import { AppPage, StaticPageId } from "../shared/types";
import {
  MIN_SYSTEM_INFO_POLL_SECONDS,
  clampSegmentBackgroundOpacity,
} from "../shared/utils/settings.util";
import { useWindowFocus } from "./hooks/use-window-focus";
import { useCustomization } from "./hooks/use-customization";
import { useTheme } from "./hooks/use-theme";
import { useMusicListener } from "./hooks/use-music-listener";
import { useLoadSettings } from "./hooks/use-settings";
import { useSystemMetrics, useAppMetrics } from "./hooks/use-system-metrics";
import { useLoadingAppMode } from "./hooks/use-loading-app-mode";
import { useGameBackground } from "./hooks/use-game-background";

export function App(): React.JSX.Element {
  useWindowFocus();
  useCustomization();
  useTheme();
  useMusicListener();
  useLoadSettings();
  useSystemMetrics();
  useAppMetrics();
  useLoadingAppMode();
  useGameBackground();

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
  const isColorPickerOpen = useAppSelector((state) => state.ui.isColorPickerOpen);
  const pageTransitionKey = staticPageId
    ? `static:${staticPageId}`
    : currentPage === AppPage.Dashboard
      ? "dashboard"
      : currentPage === AppPage.Layouts && isEditingLayout
        ? `layout-editor:${editingLayoutId ?? "new"}`
        : currentPage === AppPage.Settings
          ? `settings:${activeSubPageId ?? "main"}`
          : currentPage;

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