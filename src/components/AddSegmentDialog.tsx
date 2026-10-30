import React, { useState } from "react";
import { XLg } from "react-bootstrap-icons";
import {
  SEGMENT_CATEGORIES,
  SEGMENT_CATALOG,
  Segment,
  SegmentCategory,
} from "../segments";

const DEFAULT_CATEGORY: SegmentCategory =
  SEGMENT_CATEGORIES.find((category) =>
    SEGMENT_CATALOG.some((segment) => segment.category === category.id)
  )?.id ?? SEGMENT_CATEGORIES[0].id;

interface Props {
  onAdd: (segment: Segment) => void;
  onClose: () => void;
}

export function AddSegmentDialog({ onAdd, onClose }: Props): React.JSX.Element {
  const [activeCategory, setActiveCategory] =
    useState<SegmentCategory>(DEFAULT_CATEGORY);

  const segments = SEGMENT_CATALOG.filter(
    (segment) => segment.category === activeCategory
  );

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div
        className="dialog-panel wide add-segment-dialog p-5"
        role="dialog"
        aria-modal="true"
        aria-label="Add segment"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="d-flex align-items-center justify-content-between mb-3">
          <h2 className="page-title mb-0">Add segment</h2>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <XLg size={16} />
          </button>
        </div>
        <div className="dialog-tabs mb-3">
          {SEGMENT_CATEGORIES.map((category) => (
            <button
              key={category.id}
              type="button"
              className={`dialog-tab ${
                activeCategory === category.id ? "active" : ""
              }`}
              aria-pressed={activeCategory === category.id}
              onClick={() => setActiveCategory(category.id)}
            >
              {category.label}
            </button>
          ))}
        </div>
        {segments.length === 0 ? (
          <small className="text-body-secondary">None yet.</small>
        ) : (
          <div className="dialog-segment-options d-flex flex-column gap-1">
            {segments.map((segment) => (
              <button
                key={segment.id}
                type="button"
                className="setting-row-btn"
                onClick={() => onAdd(segment)}
              >
                <div className="d-flex align-items-center gap-3">
                  <segment.icon size={16} className="text-body-secondary" />
                  <span className="fw-medium text-body">{segment.name}</span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
