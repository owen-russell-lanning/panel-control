import React from "react";
import { XLg } from "react-bootstrap-icons";
import { useAppSelector } from "../store/hooks";
import { Layout } from "../../shared/types";

interface Props {
  excludeLayoutId?: string;
  onSelect: (layout: Layout) => void;
  onClose: () => void;
}

export function LayoutSelectionDialog({
  excludeLayoutId,
  onSelect,
  onClose,
}: Props): React.JSX.Element {
  const layouts = useAppSelector((state) =>
    state.layouts.layouts.filter((layout) => layout.id !== excludeLayoutId)
  );

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div
        className="dialog-panel wide p-5"
        role="dialog"
        aria-modal="true"
        aria-label="Select layout"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="d-flex align-items-center justify-content-between mb-3">
          <h2 className="page-title mb-0">Select layout</h2>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <XLg size={16} />
          </button>
        </div>
        {layouts.length === 0 ? (
          <small className="text-body-secondary">No layouts found.</small>
        ) : (
          <div className="d-flex flex-column gap-1">
            {layouts.map((layout) => (
              <button
                key={layout.id}
                type="button"
                className="setting-row-btn"
                onClick={() => onSelect(layout)}
              >
                <span className="fw-medium text-body text-truncate">
                  {layout.name}
                </span>
                <span className="small text-body-secondary tabular-nums">
                  {layout.segments.length} segments
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
