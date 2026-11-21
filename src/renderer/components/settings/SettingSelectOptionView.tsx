import React from "react";
import { SelectSettingOption } from "../../../shared/types/settings-framework";

interface Props {
  option: SelectSettingOption;
}

export function SettingSelectOptionView({ option }: Props): React.JSX.Element {
  return (
    <div className="setting-row-btn text-body">
      <div className="me-3">
        <span className="fw-medium text-body d-block">{option.label}</span>
        {option.description && (
          <small className="text-body-secondary d-block mt-1">{option.description}</small>
        )}
      </div>
      <select
        className="form-select form-select-sm w-auto"
        value={option.value}
        onChange={(e) => option.onChange(e.target.value)}
      >
        {option.options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}