import React from "react";
import { XLg } from "react-bootstrap-icons";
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
import { LayoutSegmentContext } from "../segments/layout-segment.context";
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
        const useDefinitionSize =
          segment.type === "cpu-core-usage" ||
          segment.type === "disk-usage" ||
          segment.type === "cpu-temperature" ||
          segment.type === "gpu-temperature";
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
        const canChangeRenderer = Boolean(onSelectRenderer && renderers.length > 1);
        const isMetricSegment =
          segment.type === "disk-usage" ||
          segment.type === "cpu-temperature" ||
          segment.type === "gpu-temperature";
        const isFullBar = isMetricSegment && renderer?.id === "full-bar";
        const isRegularBar = isMetricSegment && !isFullBar;

        return (
          <div
            key={segment.id}
            className={`layout-grid-segment settings-panel ${
              isFullBar ? `${segment.type}-full-segment` : ""
            } ${isRegularBar ? `${segment.type}-bar-segment` : ""} ${
              canChangeRenderer ? "renderer-selectable" : ""
            }`}
            role={canChangeRenderer ? "group" : undefined}
            tabIndex={canChangeRenderer ? 0 : undefined}
            aria-label={
              canChangeRenderer ? `Change renderer for ${segmentName}` : undefined
            }
            style={{
              gridColumn: `span ${cellWidth}`,
              gridRow: `span ${cellHeight}`,
            }}
            onClick={
              canChangeRenderer ? () => onSelectRenderer?.(segment) : undefined
            }
            onKeyDown={
              canChangeRenderer
                ? (event) => {
                    if (
                      event.target === event.currentTarget &&
                      (event.key === "Enter" || event.key === " ")
                    ) {
                      event.preventDefault();
                      onSelectRenderer?.(segment);
                    }
                  }
                : undefined
            }
          >
            {onRemoveSegment && (
              <button
                type="button"
                className="icon-btn layout-grid-segment-remove"
                aria-label={`Remove ${segmentName}`}
                onClick={(event) => {
                  event.stopPropagation();
                  onRemoveSegment(segment);
                }}
              >
                <XLg size={14} />
              </button>
            )}
            {segment.type !== "disk-usage" &&
              segment.type !== "cpu-temperature" &&
              segment.type !== "gpu-temperature" && (
                <div className="d-flex align-items-center gap-2 layout-grid-segment-header">
                  {SegmentIcon && (
                    <SegmentIcon size={16} className="text-body-secondary" />
                  )}
                  <span className="fw-medium text-body text-truncate">
                    {segmentName}
                  </span>
                </div>
              )}
            {SegmentComponent && (
              <LayoutSegmentContext.Provider value={segment}>
                <SegmentComponent />
              </LayoutSegmentContext.Provider>
            )}
          </div>
        );
      })}
    </div>
  );
}
