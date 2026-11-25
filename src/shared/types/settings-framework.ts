import React from "react";
import { DisplayInfo } from "./display-info";

export type SettingOptionType = "toggle" | "color" | "display" | "slider" | "select" | "button";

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

export interface DisplaySettingOption extends SettingOptionBase {
  type: "display";
  value?: number;
  displays: DisplayInfo[];
  onChange: (displayId: number) => void;
}

export interface SliderSettingOption extends SettingOptionBase {
  type: "slider";
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  defaultValue?: number;
  resetMessage?: string;
  formatValue?: (value: number) => string;
  highlightThumb?: boolean;
  renderExample?: (value: number) => React.ReactNode;
  onChange: (value: number) => void;
}

export interface SelectSettingOption extends SettingOptionBase {
  type: "select";
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}

export interface ButtonSettingOption extends SettingOptionBase {
  type: "button";
  buttonLabel: string;
  buttonVariant?: "primary" | "secondary" | "danger";
  onClick: () => void;
}

export type SettingOption =
  | ToggleSettingOption
  | ColorSettingOption
  | DisplaySettingOption
  | SliderSettingOption
  | SelectSettingOption
  | ButtonSettingOption;

export interface SettingsSubPage {
  id: string;
  title: string;
  description?: string;
  icon?: React.ReactNode;
  options: SettingOption[];
}
