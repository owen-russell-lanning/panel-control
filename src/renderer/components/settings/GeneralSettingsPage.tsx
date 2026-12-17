import React from "react";
import { useAppDispatch, useAppSelector } from "../../store/hooks";
import { updateSettings } from "../../store";
import { SettingOptionView } from "./SettingOptionView";
import { SettingOption } from "../../../shared/types";

export function GeneralSettingsPage(): React.JSX.Element {
  const dispatch = useAppDispatch();
  const settings = useAppSelector((state) => state.settings.settings);

  const options: SettingOption[] = [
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
    },
  ];

  return (
    <div className="settings-panel p-3 px-4">
      {options.map((option) => (
        <SettingOptionView key={option.id} option={option} />
      ))}
    </div>
  );
}
