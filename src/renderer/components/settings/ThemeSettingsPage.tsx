import React, { useState } from "react";
import { useAppDispatch, useAppSelector } from "../../store/hooks";
import { setThemeBackground, updateSettings } from "../../store";
import { SettingOptionView } from "./SettingOptionView";
import { SettingOption } from "../../../shared/types";
import { SegmentBackgroundPreview } from "./SegmentBackgroundPreview";
import { DEFAULT_HIGHLIGHT_COLOR } from "../../../shared/utils/color.util";
import {
  clampSegmentBackgroundOpacity,
  clampSegmentOutlineThickness,
  DEFAULT_FONT_FAMILY,
  DEFAULT_SEGMENT_BACKGROUND_OPACITY,
  DEFAULT_SEGMENT_OUTLINE_THICKNESS,
  MAX_SEGMENT_BACKGROUND_OPACITY,
  MAX_SEGMENT_OUTLINE_THICKNESS,
  MIN_SEGMENT_BACKGROUND_OPACITY,
  MIN_SEGMENT_OUTLINE_THICKNESS,
  SEGMENT_BACKGROUND_OPACITY_STEP,
  SEGMENT_OUTLINE_THICKNESS_STEP,
} from "../../../shared/utils/settings.util";

export function ThemeSettingsPage(): React.JSX.Element {
  const dispatch = useAppDispatch();
  const settings = useAppSelector((state) => state.settings.settings);
  const themeBackground = useAppSelector((state) => state.ui.themeBackground);
  const [backgroundOperation, setBackgroundOperation] = useState<
    "saving" | "restoring" | null
  >(null);
  const [backgroundError, setBackgroundError] = useState<string | null>(null);

  const chooseBackground = async (): Promise<void> => {
    setBackgroundOperation("saving");
    setBackgroundError(null);
    try {
      if (!window.panel?.themeBackground) {
        throw new Error("Theme background service is unavailable");
      }
      const image = await window.panel.themeBackground.select();
      if (image) {
        dispatch(setThemeBackground(image));
      }
    } catch (error) {
      console.error("Failed to choose theme background:", error);
      setBackgroundError(
        `Unable to save the selected background image: ${error instanceof Error ? error.message : String(error)}`
      );
    } finally {
      setBackgroundOperation(null);
    }
  };

  const restoreDefaultBackground = async (): Promise<void> => {
    setBackgroundOperation("restoring");
    setBackgroundError(null);
    try {
      if (!window.panel?.themeBackground) {
        throw new Error("Theme background service is unavailable");
      }
      await window.panel.themeBackground.clear();
      dispatch(setThemeBackground(null));
    } catch (error) {
      console.error("Failed to restore default theme background:", error);
      setBackgroundError(
        `Unable to restore the default theme background: ${error instanceof Error ? error.message : String(error)}`
      );
    } finally {
      setBackgroundOperation(null);
    }
  };

  const backgroundOptions: SettingOption[] = [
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
  ];

  const options: SettingOption[] = [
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
        {
          value: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
          label: "System Default",
        },
        {
          value: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
          label: "Inter",
        },
        {
          value: "'Roboto', -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif",
          label: "Roboto",
        },
        {
          value: "'JetBrains Mono', 'Fira Code', 'Consolas', monospace",
          label: "JetBrains Mono",
        },
        {
          value: "'Fira Code', 'Consolas', 'Monaco', monospace",
          label: "Fira Code",
        },
        {
          value: "'Space Mono', 'Consolas', monospace",
          label: "Space Mono",
        },
        {
          value: "'IBM Plex Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
          label: "IBM Plex Sans",
        },
        {
          value: "'DM Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
          label: "DM Sans",
        },
        {
          value: "'Outfit', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
          label: "Outfit",
        },
      ],
      onChange: (value: string) => {
        dispatch(updateSettings({ theme: { fontFamily: value } }));
      },
    },
    {
      id: "segment-background-opacity",
      label: "Segment background opacity",
      description: "Transparency of segment panel backgrounds",
      type: "slider",
      value: clampSegmentBackgroundOpacity(settings.theme?.segmentBackgroundOpacity),
      min: MIN_SEGMENT_BACKGROUND_OPACITY,
      max: MAX_SEGMENT_BACKGROUND_OPACITY,
      step: SEGMENT_BACKGROUND_OPACITY_STEP,
      defaultValue: DEFAULT_SEGMENT_BACKGROUND_OPACITY,
      resetMessage: `Are you sure you want to reset the segment background opacity to ${DEFAULT_SEGMENT_BACKGROUND_OPACITY}%?`,
      formatValue: (value: number) => `${value}%`,
      highlightThumb: true,
      renderExample: (value: number) => <SegmentBackgroundPreview opacity={value} />,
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
      value: clampSegmentOutlineThickness(settings.theme?.segmentOutlineThickness),
      min: MIN_SEGMENT_OUTLINE_THICKNESS,
      max: MAX_SEGMENT_OUTLINE_THICKNESS,
      step: SEGMENT_OUTLINE_THICKNESS_STEP,
      defaultValue: DEFAULT_SEGMENT_OUTLINE_THICKNESS,
      resetMessage: `Are you sure you want to reset the segment outline thickness to ${DEFAULT_SEGMENT_OUTLINE_THICKNESS}px?`,
      formatValue: (value: number) => `${value}px`,
      highlightThumb: true,
      renderExample: (value: number) => (
        <SegmentBackgroundPreview
          opacity={settings.theme?.segmentBackgroundOpacity ?? DEFAULT_SEGMENT_BACKGROUND_OPACITY}
          outlineThickness={value}
        />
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
  ];

  return (
    <div className="d-flex flex-column gap-3">
      <div className="settings-panel p-3 px-4">
        {options.map((option) => (
          <SettingOptionView key={option.id} option={option} />
        ))}
      </div>
      <section
        className="settings-panel p-3 px-4"
        aria-label="Background options"
      >
        <h3 className="fs-6 fw-semibold text-body mb-1">Background options</h3>
        <div className="setting-row-btn text-body gap-3">
          <div
            className="flex-shrink-0 rounded-2 overflow-hidden d-flex align-items-center justify-content-center"
            style={{
              width: 64,
              height: 48,
              backgroundColor: "rgba(255, 255, 255, 0.06)",
            }}
          >
            {themeBackground ? (
              <img
                src={themeBackground}
                alt="Selected background"
                className="w-100 h-100"
                style={{ objectFit: "cover" }}
              />
            ) : (
              <span className="small text-body-secondary">No image</span>
            )}
          </div>
          <div className="flex-grow-1">
            <span className="fw-medium text-body d-block">Background image</span>
            <small className="text-body-secondary">
              {themeBackground
                ? "Used when no desktop or layout background is active"
                : "Add a custom image for layouts"}
            </small>
          </div>
          <div className="d-flex flex-wrap justify-content-end gap-2">
            <button
              type="button"
              className="page-action-btn"
              disabled={backgroundOperation !== null}
              onClick={() => {
                void chooseBackground();
              }}
            >
              {backgroundOperation === "saving"
                ? "Saving…"
                : themeBackground
                  ? "Change image"
                  : "Add image"}
            </button>
            {themeBackground && (
              <button
                type="button"
                className="page-action-btn"
                disabled={backgroundOperation !== null}
                onClick={() => {
                  void restoreDefaultBackground();
                }}
              >
                {backgroundOperation === "restoring"
                  ? "Restoring…"
                  : "Restore default"}
              </button>
            )}
          </div>
        </div>
        {backgroundError && (
          <div className="small text-danger px-3 pb-2" role="alert">
            {backgroundError}
          </div>
        )}
        {backgroundOptions.map((option) => (
          <SettingOptionView key={option.id} option={option} />
        ))}
      </section>
    </div>
  );
}
