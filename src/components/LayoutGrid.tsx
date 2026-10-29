import React from "react";
import { ArrowRepeat, XLg } from "react-bootstrap-icons";
import {
  LAYOUT_GRID_COLUMNS,
  clampCellHeight,
  clampCellWidth,
} from "../constants/layout-grid";
import {
  SEGMENT_CATALOG,
  Segment,
  resolveSegmentRenderer,
} from "../segments";
import { LayoutSegment } from "../types";

interface Props {
  segments: LayoutSegment[];
  onRemoveSegment?: (segment: LayoutSegment) => void;
  onSelectRenderer?: (segment: LayoutSegment) => void;
}

const getSegmentDefinition = (type: string): Segment | undefined =>
  SEGMENT_CATALOG.find((definition) => definition.id === type);

export function LayoutGrid({
  segments,
  onRemoveSegment,
  onSelectRenderer,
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
        const renderer = resolveSegmentRenderer(definition, segment);
        const segmentName = definition?.name ?? segment.type;
        const useDefinitionSize = segment.type === "cpu-core-usage";
        const cellWidth = clampCellWidth(
          useDefinitionSize
            ? definition?.cellWidth ?? segment.cellWidth ?? 1
            : segment.cellWidth ?? definition?.cellWidth ?? 1
        );
        const cellHeight = clampCellHeight(
          useDefinitionSize
            ? definition?.cellHeight ?? segment.cellHeight ?? 1
            : segment.cellHeight ?? definition?.cellHeight ?? 1
        );
        const SegmentIcon = definition?.icon;
        const SegmentComponent = renderer?.component;
        const renderers = definition?.renderers ?? [];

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
            {onSelectRenderer && renderers.length > 1 && (
              <button
                type="button"
                className={`icon-btn layout-grid-segment-renderer ${
                  onRemoveSegment ? "before-remove" : ""
                }`}
                aria-label={`Choose renderer for ${segmentName} (currently ${
                  renderer?.name ?? "default"
                })`}
                title="Choose renderer"
                onClick={() => onSelectRenderer(segment)}
              >
                <ArrowRepeat size={14} />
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
