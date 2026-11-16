import React from "react";
import { ToggleSettingOption } from "../../../shared/types";

interface Props {
  option: ToggleSettingOption;
}

export function SettingToggleOptionView({ option }: Props): React.JSX.Element {
  return (
    <button
      type="button"
      className="setting-row-btn text-body"
      role="switch"
      aria-checked={option.value}
      onClick={() => option.onChange(!option.value)}
    >
      <div className="me-3">
        <span className="fw-medium text-body d-block">{option.label}</span>
        {option.description && (
          <small className="text-body-secondary d-block mt-1">{option.description}</small>
        )}
      </div>
      <div className="custom-switch mb-0 pointer-events-none" aria-hidden="true">
        <input
          id={option.id}
          type="checkbox"
          checked={option.value}
          readOnly
          tabIndex={-1}
        />
        <span className="custom-switch-slider" />
      </div>
    </button>
  );
}
