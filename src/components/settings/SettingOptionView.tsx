import React from "react";
import { SettingOption } from "../../types";
import { SettingToggleOptionView } from "./SettingToggleOptionView";

interface Props {
  option: SettingOption;
}

export function SettingOptionView({ option }: Props): React.JSX.Element {
  switch (option.type) {
    case "toggle":
      return <SettingToggleOptionView option={option} />;
  }
}
