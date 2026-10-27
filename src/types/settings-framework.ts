import React from "react";

export type SettingOptionType = "toggle" | "color";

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

export interface ColorSettingOption extends SettingOptionBase {
  type: "color";
  value: string;
}

export type SettingOption = ToggleSettingOption | ColorSettingOption;

export interface SettingsSubPage {
  id: string;
  title: string;
  description?: string;
  icon?: React.ReactNode;
  options: SettingOption[];
}
