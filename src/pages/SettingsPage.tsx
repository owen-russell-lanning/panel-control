import React, { useEffect, useMemo } from "react";
import { ChevronRight, Display, Palette, Sliders } from "react-bootstrap-icons";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { loadDisplays, setActiveSubPage, updateSettings } from "../store";
import { SettingsSubPage } from "../types";
import { SettingsSubPageView } from "../components/settings";
import { PageHeader } from "../components/PageHeader";
import { DEFAULT_HIGHLIGHT_COLOR } from "../utils/color.util";
import {
  clampRefreshSeconds,
  clampSystemInfoPollSeconds,
  DEFAULT_REFRESH_SECONDS,
  DEFAULT_SYSTEM_INFO_POLL_SECONDS,
  MAX_REFRESH_SECONDS,
  MAX_SYSTEM_INFO_POLL_SECONDS,
  MIN_INTERVAL_SECONDS,
} from "../utils/settings.util";

export function SettingsPage(): React.JSX.Element {
  const dispatch = useAppDispatch();
  const settings = useAppSelector((state) => state.settings.settings);
  const activeSubPageId = useAppSelector((state) => state.settings.activeSubPageId);
  const displays = useAppSelector((state) => state.displays.displays);

  useEffect(() => {
    dispatch(loadDisplays());
  }, [dispatch]);

  const subPages: SettingsSubPage[] = useMemo(() => {
    return [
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
            min: MIN_INTERVAL_SECONDS,
            max: MAX_SYSTEM_INFO_POLL_SECONDS,
            unit: "s",
            defaultValue: DEFAULT_SYSTEM_INFO_POLL_SECONDS,
            resetMessage: `Are you sure you want to reset the system info poll interval to ${DEFAULT_SYSTEM_INFO_POLL_SECONDS} s?`,
            onChange: (value: number) => {
              dispatch(
                updateSettings({ systemInfoPollSeconds: clampSystemInfoPollSeconds(value) })
              );
            },
          },
          {
            id: "refresh-seconds",
            label: "Refresh interval",
            description: "How often the UI updates system metrics",
            type: "slider",
            value: clampRefreshSeconds(settings.refreshSeconds),
            min: MIN_INTERVAL_SECONDS,
            max: MAX_REFRESH_SECONDS,
            unit: "s",
            defaultValue: DEFAULT_REFRESH_SECONDS,
            resetMessage: `Are you sure you want to reset the refresh interval to ${DEFAULT_REFRESH_SECONDS} s?`,
            onChange: (value: number) => {
              dispatch(updateSettings({ refreshSeconds: clampRefreshSeconds(value) }));
            },
          },
        ],
      },
    ];
  }, [
    settings.isDebug,
    settings.systemInfoPollSeconds,
    settings.refreshSeconds,
    settings.theme?.highlightColor,
    settings.displayId,
    displays,
    dispatch,
  ]);

  const activeSubPage = subPages.find((p) => p.id === activeSubPageId);

  return (
    <div className="container-fluid p-4">
      <div className="page-container">
        <PageHeader
          title="Settings"
          subtitle={
            activeSubPage
              ? `${activeSubPage.title} Settings — ${activeSubPage.description}`
              : undefined
          }
          onBack={activeSubPage ? () => dispatch(setActiveSubPage(null)) : undefined}
        />
        {activeSubPage ? (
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
          </div>
        )}
      </div>
    </div>
  );
}
