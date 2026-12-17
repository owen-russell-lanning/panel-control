import React, { useState } from "react";
import { useAppDispatch, useAppSelector } from "../../store/hooks";
import { updateSettings } from "../../store";
import { ConfirmDialog } from "../ConfirmDialog";
import { SettingOptionView } from "./SettingOptionView";
import { SettingOption } from "../../../shared/types";
import {
  clampSystemInfoPollSeconds,
  DEFAULT_SYSTEM_INFO_POLL_SECONDS,
  MAX_SYSTEM_INFO_POLL_SECONDS,
  MIN_SYSTEM_INFO_POLL_SECONDS,
  SYSTEM_INFO_POLL_STEP_SECONDS,
} from "../../../shared/utils/settings.util";

export function AdvancedSettingsPage(): React.JSX.Element {
  const dispatch = useAppDispatch();
  const settings = useAppSelector((state) => state.settings.settings);
  const [showClearArtworkCacheConfirm, setShowClearArtworkCacheConfirm] =
    useState(false);

  const handleClearArtworkCache = async () => {
    await window.panel?.game.clearArtworkCache();
    setShowClearArtworkCacheConfirm(false);
  };

  const options: SettingOption[] = [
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
      description:
        "Remove all cached game artwork. Artwork will be re-fetched on next game detection.",
      type: "button",
      buttonLabel: "Clear Cache",
      buttonVariant: "danger",
      onClick: () => setShowClearArtworkCacheConfirm(true),
    },
  ];

  return (
    <>
      <div className="settings-panel p-3 px-4">
        {options.map((option) => (
          <SettingOptionView key={option.id} option={option} />
        ))}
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
