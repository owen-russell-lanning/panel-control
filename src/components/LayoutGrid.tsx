import React from "react";
import { XLg } from "react-bootstrap-icons";
import {
  LAYOUT_GRID_COLUMNS,
  clampCellHeight,
  clampCellWidth,
} from "../constants/layout-grid";
import { SEGMENT_CATALOG, Segment } from "../segments";
import { LayoutSegment } from "../types";

interface Props {
  segments: LayoutSegment[];
  onRemoveSegment?: (segment: LayoutSegment) => void;
}

const getSegmentDefinition = (type: string): Segment | undefined =>
  SEGMENT_CATALOG.find((definition) => definition.id === type);

export function LayoutGrid({
  segments,
  onRemoveSegment,
}: Props): React.JSX.Element {
  return (
    <div
      className="layout-grid"
      style={
        {
          "--layout-grid-columns": LAYOUT_GRID_COLUMNS,
        } as React.CSSProperties
      }
    >
      {segments.map((segment) => {
        const definition = getSegmentDefinition(segment.type);
        const segmentName = definition?.name ?? segment.type;
        const cellWidth = clampCellWidth(
          segment.cellWidth ?? definition?.cellWidth ?? 1
        );
        const cellHeight = clampCellHeight(
          segment.cellHeight ?? definition?.cellHeight ?? 1
        );
        const SegmentIcon = definition?.icon;
        const SegmentComponent = definition?.component;
        return (
          <div
            key={segment.id}
            className="layout-grid-segment settings-panel"
            style={{
              gridColumn: `span ${cellWidth}`,
              gridRow: `span ${cellHeight}`,
            }}
          >
            {onRemoveSegment && (
              <button
                type="button"
                className="icon-btn layout-grid-segment-remove"
                aria-label={`Remove ${segmentName}`}
                onClick={() => onRemoveSegment(segment)}
              >
                <XLg size={14} />
              </button>
            )}
            <div className="d-flex align-items-center gap-2 layout-grid-segment-header">
              {SegmentIcon && (
                <SegmentIcon size={16} className="text-body-secondary" />
              )}
              <span className="fw-medium text-body text-truncate">
                {segmentName}
              </span>
            </div>
            {SegmentComponent && <SegmentComponent />}
          </div>
        );
      })}
    </div>
  );
}
