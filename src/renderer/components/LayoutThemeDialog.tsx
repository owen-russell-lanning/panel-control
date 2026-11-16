import React from "react";
import { XLg } from "react-bootstrap-icons";

interface Props {
  dynamicHighlightColor: boolean;
  onChangeDynamicHighlightColor: (enabled: boolean) => void;
  onClose: () => void;
}

export function LayoutThemeDialog({
  dynamicHighlightColor,
  onChangeDynamicHighlightColor,
  onClose,
}: Props): React.JSX.Element {
  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div
        className="dialog-panel p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Layout theme settings"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="d-flex align-items-center justify-content-between mb-2">
          <h2 className="page-title mb-0">Layout theme</h2>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <XLg size={16} />
          </button>
        </div>
        <button
          type="button"
          className="setting-row-btn text-body"
          role="switch"
          aria-checked={dynamicHighlightColor}
          onClick={() =>
            onChangeDynamicHighlightColor(!dynamicHighlightColor)
          }
        >
          <div className="me-3 text-start">
            <span className="fw-medium text-body d-block">
              Dynamic highlight color
            </span>
            <small className="text-body-secondary d-block mt-1">
              Pull highlight color from background
            </small>
          </div>
          <div
            className="custom-switch mb-0 pointer-events-none"
            aria-hidden="true"
          >
            <input
              type="checkbox"
              checked={dynamicHighlightColor}
              readOnly
              tabIndex={-1}
            />
            <span className="custom-switch-slider" />
          </div>
        </button>
      </div>
    </div>
  );
}
