import React from "react";
import { SettingOption } from "../../../shared/types";
import { SettingColorOptionView } from "./SettingColorOptionView";
import { SettingDisplayOptionView } from "./SettingDisplayOptionView";
import { SettingSelectOptionView } from "./SettingSelectOptionView";
import { SettingSliderOptionView } from "./SettingSliderOptionView";
import { SettingToggleOptionView } from "./SettingToggleOptionView";
import { SettingButtonOptionView } from "./SettingButtonOptionView";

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
    case "slider":
      return <SettingSliderOptionView option={option} />;
    case "select":
      return <SettingSelectOptionView option={option} />;
    case "button":
      return <SettingButtonOptionView option={option} />;
  }
}
