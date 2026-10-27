import React from "react";

export type SettingOptionType = "toggle";

export interface SettingOptionBase {
  id: string;
  label: string;
  description?: string;
  type: SettingOptionType;
}

export interface ToggleSettingOption extends SettingOptionBase {
  type: "toggle";
  value: boolean;
  onChange: (value: boolean) => void;
}

export type SettingOption = ToggleSettingOption;

export interface SettingsSubPage {
  id: string;
  title: string;
  description?: string;
  icon?: React.ReactNode;
  options: SettingOption[];
}
