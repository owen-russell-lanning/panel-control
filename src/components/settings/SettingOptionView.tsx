import React from "react";
import { SettingOption } from "../../types";
import { SettingColorOptionView } from "./SettingColorOptionView";
import { SettingDisplayOptionView } from "./SettingDisplayOptionView";
import { SettingToggleOptionView } from "./SettingToggleOptionView";

interface Props {
  option: SettingOption;
}

export function SettingOptionView({ option }: Props): React.JSX.Element {
  switch (option.type) {
    case "toggle":
      return <SettingToggleOptionView option={option} />;
    case "color":
      return <SettingColorOptionView option={option} />;
    case "display":
      return <SettingDisplayOptionView option={option} />;
  }
}
