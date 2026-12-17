import React from "react";
import { useAppDispatch, useAppSelector } from "../../store/hooks";
import { updateSettings } from "../../store";
import { SettingOptionView } from "./SettingOptionView";
import { SettingOption } from "../../../shared/types";

export function DisplaysSettingsPage(): React.JSX.Element {
  const dispatch = useAppDispatch();
  const settings = useAppSelector((state) => state.settings.settings);
  const displays = useAppSelector((state) => state.displays.displays);

  const options: SettingOption[] = [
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
  ];

  return (
    <div className="settings-panel p-3 px-4">
      {options.map((option) => (
        <SettingOptionView key={option.id} option={option} />
      ))}
    </div>
  );
}
