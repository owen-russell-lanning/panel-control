import React, { useEffect, useMemo, useState } from "react";
import { ChevronRight, Controller, Display, Gear, Link45deg, Palette, Sliders, Trash } from "react-bootstrap-icons";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { loadDisplays, setActiveSubPage, updateSettings } from "../store";
import { SettingsSubPage } from "../../shared/types";
import { GameSettingsPage, IntegrationsSettingsPage, SegmentBackgroundPreview, SettingsSubPageView } from "../components/settings";
import { PageHeader } from "../components/PageHeader";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { DEFAULT_HIGHLIGHT_COLOR } from "../../shared/utils/color.util";
import {
  clampSegmentBackgroundOpacity,
  clampSegmentOutlineThickness,
  clampSystemInfoPollSeconds,
  DEFAULT_FONT_FAMILY,
  DEFAULT_SEGMENT_BACKGROUND_OPACITY,
  DEFAULT_SEGMENT_OUTLINE_THICKNESS,
  DEFAULT_SYSTEM_INFO_POLL_SECONDS,
  MAX_SEGMENT_BACKGROUND_OPACITY,
  MAX_SEGMENT_OUTLINE_THICKNESS,
  MAX_SYSTEM_INFO_POLL_SECONDS,
  MIN_SEGMENT_BACKGROUND_OPACITY,
  MIN_SEGMENT_OUTLINE_THICKNESS,
  MIN_SYSTEM_INFO_POLL_SECONDS,
  SEGMENT_BACKGROUND_OPACITY_STEP,
  SEGMENT_OUTLINE_THICKNESS_STEP,
  SYSTEM_INFO_POLL_STEP_SECONDS,
} from "../../shared/utils/settings.util";

export function SettingsPage(): React.JSX.Element {
  const dispatch = useAppDispatch();
  const settings = useAppSelector((state) => state.settings.settings);
  const [showClearArtworkCacheConfirm, setShowClearArtworkCacheConfirm] = useState(false);
  const activeSubPageId = useAppSelector((state) => state.settings.activeSubPageId);
  const displays = useAppSelector((state) => state.displays.displays);

  useEffect(() => {
    dispatch(loadDisplays());
  }, [dispatch]);

  const handleClearArtworkCache = async () => {
    await window.panel?.game.clearArtworkCache();
    setShowClearArtworkCacheConfirm(false);
  };

  const subPages: SettingsSubPage[] = useMemo(() => {
    return [
      {
        id: "general",
        title: "General",
        description: "Startup and application behavior",
        icon: <Gear size={18} />,
        options: [
          {
            id: "start-fullscreen",
            label: "Start fullscreen",
            description: "Open Panel Control fullscreen when the application starts",
            type: "toggle",
            value: Boolean(settings.startFullscreen),
            onChange: (value: boolean) => {
              dispatch(updateSettings({ startFullscreen: value }));
            },
          },
          {
            id: "run-on-startup",
            label: "Run on startup",
            description: "Launch Panel Control automatically when you log in",
            type: "toggle",
            value: Boolean(settings.runOnStartup),
            onChange: (value: boolean) => {
              dispatch(updateSettings({ runOnStartup: value }));
            },
          },
          {
            id: "loading-app-mode",
            label: "Loading app mode",
            description: "Show a loading screen when an app or game is launched",
            type: "toggle",
            value: Boolean(settings.loadingAppMode),
            onChange: (value: boolean) => {
              dispatch(updateSettings({ loadingAppMode: value }));
            },
          }
        ],
      },
      {
        id: "theme",
        title: "Theme",
        description: "Colors and appearance of the application",
        icon: <Palette size={18} />,
        options: [
          {
            id: "highlight-color",
            label: "Highlight color",
            description: "Accent color used for highlights and active states",
            type: "color",
            value: settings.theme?.highlightColor ?? DEFAULT_HIGHLIGHT_COLOR,
          },
          {
            id: "font-family",
            label: "Font family",
            description: "Font used throughout the application",
            type: "select",
            value: settings.theme?.fontFamily ?? DEFAULT_FONT_FAMILY,
            options: [
              { value: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif", label: "System Default" },
              { value: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif", label: "Inter" },
              { value: "'Roboto', -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif", label: "Roboto" },
              { value: "'JetBrains Mono', 'Fira Code', 'Consolas', monospace", label: "JetBrains Mono" },
              { value: "'Fira Code', 'Consolas', 'Monaco', monospace", label: "Fira Code" },
              { value: "'Space Mono', 'Consolas', monospace", label: "Space Mono" },
              { value: "'IBM Plex Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif", label: "IBM Plex Sans" },
              { value: "'DM Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif", label: "DM Sans" },
              { value: "'Outfit', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif", label: "Outfit" },
            ],
            onChange: (value: string) => {
              dispatch(updateSettings({ theme: { fontFamily: value } }));
            },
          },
          {
            id: "use-desktop-background",
            label: "Use desktop background",
            description: "Show the desktop background behind the dashboard",
            type: "toggle",
            value: Boolean(settings.theme?.useDesktopBackground),
            onChange: (value: boolean) => {
              dispatch(updateSettings({ theme: { useDesktopBackground: value } }));
            },
          },
          {
            id: "segment-background-opacity",
            label: "Segment background opacity",
            description:
              "Transparency of segment panel backgrounds",
            type: "slider",
            value: clampSegmentBackgroundOpacity(
              settings.theme?.segmentBackgroundOpacity
            ),
            min: MIN_SEGMENT_BACKGROUND_OPACITY,
            max: MAX_SEGMENT_BACKGROUND_OPACITY,
            step: SEGMENT_BACKGROUND_OPACITY_STEP,
            defaultValue: DEFAULT_SEGMENT_BACKGROUND_OPACITY,
            resetMessage: `Are you sure you want to reset the segment background opacity to ${DEFAULT_SEGMENT_BACKGROUND_OPACITY}%?`,
            formatValue: (value: number) => `${value}%`,
            highlightThumb: true,
            renderExample: (value: number) => (
              <SegmentBackgroundPreview opacity={value} />
            ),
            onChange: (value: number) => {
              dispatch(
                updateSettings({
                  theme: {
                    segmentBackgroundOpacity: clampSegmentBackgroundOpacity(value),
                  },
                })
              );
            },
          },
          {
            id: "segment-outline-thickness",
            label: "Segment outline thickness",
            description: "Thickness of the dark outline around segments",
            type: "slider",
            value: clampSegmentOutlineThickness(
              settings.theme?.segmentOutlineThickness
            ),
            min: MIN_SEGMENT_OUTLINE_THICKNESS,
            max: MAX_SEGMENT_OUTLINE_THICKNESS,
            step: SEGMENT_OUTLINE_THICKNESS_STEP,
            defaultValue: DEFAULT_SEGMENT_OUTLINE_THICKNESS,
            resetMessage: `Are you sure you want to reset the segment outline thickness to ${DEFAULT_SEGMENT_OUTLINE_THICKNESS}px?`,
            formatValue: (value: number) => `${value}px`,
            highlightThumb: true,
            renderExample: (value: number) => (
              <SegmentBackgroundPreview opacity={settings.theme?.segmentBackgroundOpacity ?? DEFAULT_SEGMENT_BACKGROUND_OPACITY} outlineThickness={value} />
            ),
            onChange: (value: number) => {
              dispatch(
                updateSettings({
                  theme: {
                    segmentOutlineThickness: clampSegmentOutlineThickness(value),
                  },
                })
              );
            },
          },
        ],
      },
      {
        id: "displays",
        title: "Displays",
        description: "Choose which monitor the application is shown on",
        icon: <Display size={18} />,
        options: [
          {
            id: "display-id",
            label: "Application display",
            description: "The monitor used to show the application window",
            type: "display",
            value: settings.displayId,
            displays,
            onChange: (displayId: number) => {
              dispatch(updateSettings({ displayId }));
            },
          },
        ],
      },
      {
        id: "integrations",
        title: "Integrations",
        description: "Connect external services and devices",
        icon: <Link45deg size={18} />,
        options: [],
      },
      {
        id: "advanced",
        title: "Advanced",
        description: "Developer flags and experimental configurations",
        icon: <Sliders size={18} />,
        options: [
          {
            id: "debug-mode",
            label: "Debug Mode",
            description: "Enable verbose logging and diagnostic output",
            type: "toggle",
            value: Boolean(settings.isDebug),
            onChange: (value: boolean) => {
              dispatch(updateSettings({ isDebug: value }));
            },
          },
          {
            id: "system-info-poll-seconds",
            label: "System info poll interval",
            description: "How often the background worker collects system info",
            type: "slider",
            value: clampSystemInfoPollSeconds(settings.systemInfoPollSeconds),
            min: MIN_SYSTEM_INFO_POLL_SECONDS,
            max: MAX_SYSTEM_INFO_POLL_SECONDS,
            step: SYSTEM_INFO_POLL_STEP_SECONDS,
            defaultValue: DEFAULT_SYSTEM_INFO_POLL_SECONDS,
            resetMessage: `Are you sure you want to reset the system info poll interval to ${DEFAULT_SYSTEM_INFO_POLL_SECONDS} s?`,
            formatValue: (value: number) =>
              value < 1 ? `${Math.round(value * 1000)} ms` : `${value} s`,
            highlightThumb: true,
            onChange: (value: number) => {
              dispatch(
                updateSettings({ systemInfoPollSeconds: clampSystemInfoPollSeconds(value) })
              );
            },
          },
          {
            id: "clear-artwork-cache",
            label: "Clear Artwork Cache",
            description: "Remove all cached game artwork. Artwork will be re-fetched on next game detection.",
            type: "button",
            buttonLabel: "Clear Cache",
            buttonVariant: "danger",
            onClick: () => setShowClearArtworkCacheConfirm(true),
          },
        ],
      },
    ];
  }, [
    settings.isDebug,
    settings.loadingAppMode,
    settings.runOnStartup,
    settings.startFullscreen,
    settings.systemInfoPollSeconds,
    settings.theme?.highlightColor,
    settings.theme?.fontFamily,
    settings.theme?.useDesktopBackground,
    settings.theme?.segmentBackgroundOpacity,
    settings.theme?.segmentOutlineThickness,
    settings.displayId,
    displays,
    dispatch,
  ]);

  const activeSubPage = subPages.find((p) => p.id === activeSubPageId);
  const isGameSettingsOpen = activeSubPageId === "games";
  const isIntegrationsSettingsOpen = activeSubPageId === "integrations";
  const isSubPageOpen = Boolean(activeSubPage) || isGameSettingsOpen;

  return (
    <>
      <div className="container-fluid p-4">
      <div className="page-container">
        <PageHeader
          title={
            isGameSettingsOpen
              ? "Game Monitoring"
              : isIntegrationsSettingsOpen
                ? "Integrations"
                : "Settings"
          }
          subtitle={
            isGameSettingsOpen
              ? "Configure per-game monitoring"
              : isIntegrationsSettingsOpen
                ? "Manage connected services"
              : activeSubPage
                ? `${activeSubPage.title} Settings — ${activeSubPage.description}`
              : undefined
          }
          onBack={isSubPageOpen ? () => dispatch(setActiveSubPage(null)) : undefined}
        />
        {isGameSettingsOpen ? (
          <GameSettingsPage />
        ) : isIntegrationsSettingsOpen ? (
          <IntegrationsSettingsPage />
        ) : activeSubPage ? (
          <SettingsSubPageView subPage={activeSubPage} />
        ) : (
          <div className="d-flex flex-column gap-2">
            {subPages.map((subPage) => (
              <button
                key={subPage.id}
                type="button"
                className="settings-card-btn d-flex align-items-center justify-content-between p-3 px-4 rounded-3 text-body text-start"
                onClick={() => dispatch(setActiveSubPage(subPage.id))}
              >
                <div className="d-flex align-items-center gap-3">
                  {subPage.icon && (
                    <div className="text-body-secondary">{subPage.icon}</div>
                  )}
                  <div>
                    <div className="fw-medium text-body">{subPage.title}</div>
                    {subPage.description && (
                      <small className="text-body-secondary d-block mt-1">
                        {subPage.description}
                      </small>
                    )}
                  </div>
                </div>
                <ChevronRight size={15} className="text-body-secondary" />
              </button>
            ))}
            <button
              type="button"
              className="settings-card-btn d-flex align-items-center justify-content-between p-3 px-4 rounded-3 text-body text-start"
              onClick={() => dispatch(setActiveSubPage("games"))}
            >
              <div className="d-flex align-items-center gap-3">
                <div className="text-body-secondary">
                  <Controller size={18} />
                </div>
                <div>
                  <div className="fw-medium text-body">Game Monitoring</div>
                  <small className="text-body-secondary d-block mt-1">
                    Manage per-game monitoring
                  </small>
                </div>
              </div>
              <ChevronRight size={15} className="text-body-secondary" />
            </button>
          </div>
        )}
      </div>
    </div>
    {showClearArtworkCacheConfirm && (
      <ConfirmDialog
        title="Clear Artwork Cache"
        message="This will remove all cached game artwork. Artwork will be re-fetched from Steam or RAWG on next game detection. This cannot be undone."
        confirmLabel="Clear Cache"
        cancelLabel="Cancel"
        onConfirm={handleClearArtworkCache}
        onClose={() => setShowClearArtworkCacheConfirm(false)}
      />
    )}
  </>
  );
}
