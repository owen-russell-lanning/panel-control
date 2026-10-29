import React from "react";
import { createPortal } from "react-dom";
import { XLg } from "react-bootstrap-icons";

interface Props {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmDialog({
  title,
  message,
  confirmLabel = "Yes",
  cancelLabel = "No",
  onConfirm,
  onClose,
}: Props): React.JSX.Element {
  return createPortal(
    <div className="dialog-backdrop" onClick={onClose}>
      <div
        className="dialog-panel p-4"
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="d-flex align-items-center justify-content-between mb-2">
          <h2 className="page-title mb-0">{title}</h2>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <XLg size={16} />
          </button>
        </div>
        {message && <p className="text-body-secondary mb-4">{message}</p>}
        <div className="d-flex justify-content-end gap-2">
          <button type="button" className="page-action-btn" onClick={onClose}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className="page-action-btn dialog-confirm-btn"
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
