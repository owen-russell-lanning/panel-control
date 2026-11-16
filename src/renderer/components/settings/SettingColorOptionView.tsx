import React from "react";
import { useAppDispatch, useAppSelector } from "../../store/hooks";
import { openColorPicker } from "../../store";
import { ColorSettingOption } from "../../../shared/types";

interface Props {
  option: ColorSettingOption;
}

export function SettingColorOptionView({ option }: Props): React.JSX.Element {
  const dispatch = useAppDispatch();
  const isColorPickerOpen = useAppSelector((state) => state.ui.isColorPickerOpen);

  return (
    <button
      type="button"
      className="setting-row-btn text-body"
      aria-expanded={isColorPickerOpen}
      aria-haspopup="dialog"
      onClick={() => dispatch(openColorPicker())}
    >
      <div className="me-3">
        <span className="fw-medium text-body d-block">{option.label}</span>
        {option.description && (
          <small className="text-body-secondary d-block mt-1">{option.description}</small>
        )}
      </div>
      <span
        className="color-swatch"
        style={{ backgroundColor: option.value }}
        aria-hidden="true"
      />
    </button>
  );
}
