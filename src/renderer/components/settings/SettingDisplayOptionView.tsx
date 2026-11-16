import React from "react";
import { Check2, Star } from "react-bootstrap-icons";
import { DisplaySettingOption } from "../../../shared/types";

interface Props {
  option: DisplaySettingOption;
}

export function SettingDisplayOptionView({ option }: Props): React.JSX.Element {
  const { displays, value, onChange } = option;

  if (displays.length === 0) {
    return (
      <small className="text-body-secondary d-block">No displays detected.</small>
    );
  }

  return (
    <div className="d-flex flex-column gap-1">
      {displays.map((display) => {
        const isSelected = display.id === value;
        return (
          <button
            key={display.id}
            type="button"
            className={`setting-row-btn ${isSelected ? "selected" : ""}`}
            aria-pressed={isSelected}
            onClick={() => onChange(display.id)}
          >
            <div className="d-flex align-items-center gap-2">
              <span className="fw-medium text-body">{display.label}</span>
              {display.isPrimary && (
                <Star size={12} className="text-body-secondary" aria-label="Primary display" />
              )}
              <small className="text-body-secondary">
                {display.resolution.width}×{display.resolution.height}
              </small>
            </div>
            {isSelected && <Check2 size={16} className="text-body" />}
          </button>
        );
      })}
    </div>
  );
}
