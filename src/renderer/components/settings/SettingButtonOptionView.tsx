import React from "react";
import { SettingOption } from "../../../shared/types";

interface Props {
  option: Extract<SettingOption, { type: "button" }>;
}

export function SettingButtonOptionView({ option }: Props): React.JSX.Element {
  const variant = option.buttonVariant ?? "secondary";
  const variantClass = variant === "primary"
    ? "dialog-confirm-btn"
    : variant === "danger"
    ? "btn-danger"
    : "";

  return (
    <div className="setting-row-btn text-body">
      <div className="me-3">
        <div className="fw-medium text-body">{option.label}</div>
        {option.description && (
          <small className="text-body-secondary">{option.description}</small>
        )}
      </div>
      <button
        type="button"
        className={`page-action-btn ${variantClass}`}
        onClick={option.onClick}
      >
        {option.buttonLabel}
      </button>
    </div>
  );
}