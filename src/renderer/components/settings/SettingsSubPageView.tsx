import React from "react";
import { SettingsSubPage } from "../../../shared/types";
import { SettingOptionView } from "./SettingOptionView";

interface Props {
  subPage: SettingsSubPage;
}

export function SettingsSubPageView({ subPage }: Props): React.JSX.Element {
  return (
    <div className="settings-panel p-3 px-4">
      {subPage.options.map((option) => (
        <SettingOptionView key={option.id} option={option} />
      ))}
    </div>
  );
}
