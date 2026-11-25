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
    <div className="d-flex align-items-center justify-content-between py-2">
      <div>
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