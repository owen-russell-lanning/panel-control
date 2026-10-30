import React, { useState } from "react";
import { createPortal } from "react-dom";
import { XLg } from "react-bootstrap-icons";
import { useAppSelector } from "../store/hooks";
import { LayoutSegment } from "../types";

interface Props {
  segment: LayoutSegment;
  excludeLayoutId?: string;
  onSave: (layoutId: string, label: string) => void;
  onClose: () => void;
}

export function GoToLayoutEditDialog({
  segment,
  excludeLayoutId,
  onSave,
  onClose,
}: Props): React.JSX.Element {
  const layouts = useAppSelector((state) =>
    state.layouts.layouts.filter((layout) => layout.id !== excludeLayoutId)
  );
  const selectedLayout = layouts.find((layout) => layout.id === segment.layoutId);
  const [layoutId, setLayoutId] = useState(
    selectedLayout?.id ?? layouts[0]?.id ?? ""
  );
  const [label, setLabel] = useState(segment.label ?? "");
  const activeLayout = layouts.find((layout) => layout.id === layoutId);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeLayout) {
      return;
    }
    onSave(activeLayout.id, label.trim());
  };

  return createPortal(
    <div className="dialog-backdrop" onClick={onClose}>
      <form
        className="dialog-panel p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Edit layout action"
        onSubmit={handleSubmit}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="d-flex align-items-center justify-content-between mb-3">
          <h2 className="page-title mb-0">Edit layout action</h2>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <XLg size={16} />
          </button>
        </div>
        <label className="form-label" htmlFor="action-layout">
          Linked layout
        </label>
        <select
          id="action-layout"
          className="form-select mb-3"
          value={layoutId}
          disabled={layouts.length === 0}
          onChange={(event) => setLayoutId(event.target.value)}
        >
          {layouts.length === 0 ? (
            <option value="">No layouts available</option>
          ) : (
            layouts.map((layout) => (
              <option key={layout.id} value={layout.id}>
                {layout.name}
              </option>
            ))
          )}
        </select>
        <label className="form-label" htmlFor="action-layout-label">
          Action text
        </label>
        <input
          id="action-layout-label"
          type="text"
          className="form-control mb-3"
          value={label}
          placeholder={activeLayout?.name ?? ""}
          autoFocus
          onChange={(event) => setLabel(event.target.value)}
        />
        <div className="d-flex justify-content-end gap-2">
          <button type="button" className="page-action-btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            className="page-action-btn"
            disabled={!activeLayout}
          >
            Save
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
}
