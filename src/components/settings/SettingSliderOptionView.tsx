import React, { useState } from "react";
import { ArrowCounterclockwise } from "react-bootstrap-icons";
import { ConfirmDialog } from "../ConfirmDialog";
import { SliderSettingOption } from "../../types";

interface Props {
  option: SliderSettingOption;
}

export function SettingSliderOptionView({ option }: Props): React.JSX.Element {
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);

  const handleReset = () => {
    setIsResetConfirmOpen(false);
    if (option.defaultValue !== undefined) {
      option.onChange(option.defaultValue);
    }
  };

  return (
    <div className="setting-slider-row text-body">
      <div className="d-flex align-items-center justify-content-between gap-3">
        <div>
          <span className="fw-medium text-body d-block">{option.label}</span>
          {option.description && (
            <small className="text-body-secondary d-block mt-1">{option.description}</small>
          )}
        </div>
        <span className="text-body-secondary text-nowrap">
          {option.formatValue
            ? option.formatValue(option.value)
            : `${option.value}${option.unit ? ` ${option.unit}` : ""}`}
        </span>
      </div>
      <input
        type="range"
        className="form-range mt-2"
        min={option.min}
        max={option.max}
        step={option.step ?? 1}
        value={option.value}
        aria-label={option.label}
        onChange={(event) => option.onChange(Number(event.target.value))}
      />
      {option.defaultValue !== undefined && (
        <div className="d-flex justify-content-end mt-1">
          <button
            type="button"
            className="setting-reset-btn"
            disabled={option.value === option.defaultValue}
            onClick={() => setIsResetConfirmOpen(true)}
          >
            <ArrowCounterclockwise size={12} />
            Reset
          </button>
        </div>
      )}
      {isResetConfirmOpen && (
        <ConfirmDialog
          title={`Reset ${option.label}?`}
          message={option.resetMessage}
          confirmLabel="Reset"
          cancelLabel="Cancel"
          onConfirm={handleReset}
          onClose={() => setIsResetConfirmOpen(false)}
        />
      )}
    </div>
  );
}
