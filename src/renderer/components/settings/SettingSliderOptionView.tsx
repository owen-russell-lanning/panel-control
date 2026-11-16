import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowCounterclockwise } from "react-bootstrap-icons";
import { ConfirmDialog } from "../ConfirmDialog";
import { SliderSettingOption } from "../../../shared/types";

interface Props {
  option: SliderSettingOption;
}

export function SettingSliderOptionView({ option }: Props): React.JSX.Element {
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [value, setValue] = useState(option.value);
  const valueRef = useRef(option.value);
  const committedValueRef = useRef(option.value);
  const commitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (option.value !== committedValueRef.current) {
      if (commitTimerRef.current !== null) {
        clearTimeout(commitTimerRef.current);
        commitTimerRef.current = null;
      }
      valueRef.current = option.value;
      setValue(option.value);
      committedValueRef.current = option.value;
    }
  }, [option.value]);

  const commitValue = () => {
    if (commitTimerRef.current !== null) {
      clearTimeout(commitTimerRef.current);
      commitTimerRef.current = null;
    }
    if (valueRef.current !== committedValueRef.current) {
      committedValueRef.current = valueRef.current;
      option.onChange(valueRef.current);
    }
  };

  useEffect(() => {
    return () => {
      commitValue();
    };
  }, []);

  const handleChange = (nextValue: number) => {
    valueRef.current = nextValue;
    setValue(nextValue);
    if (commitTimerRef.current !== null) {
      clearTimeout(commitTimerRef.current);
    }
    commitTimerRef.current = setTimeout(() => {
      commitTimerRef.current = null;
      commitValue();
    }, 150);
  };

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
            ? option.formatValue(value)
            : `${value}${option.unit ? ` ${option.unit}` : ""}`}
        </span>
      </div>
      <input
        type="range"
        className={`form-range mt-2${option.highlightThumb ? " setting-slider-highlight" : ""}`}
        min={option.min}
        max={option.max}
        step={option.step ?? 1}
        value={value}
        aria-label={option.label}
        onChange={(event) => handleChange(Number(event.target.value))}
        onBlur={commitValue}
        onPointerUp={commitValue}
        onKeyUp={commitValue}
      />
      {option.defaultValue !== undefined && (
        <div className="d-flex justify-content-end mt-1">
          <button
            type="button"
            className="setting-reset-btn"
            disabled={value === option.defaultValue}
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
      {option.renderExample &&
        createPortal(
          <div className="side-preview-panel" role="region" aria-label="Segment preview">
            {option.renderExample(value)}
          </div>,
          document.getElementById("root") ?? document.body
        )}
    </div>
  );
}
