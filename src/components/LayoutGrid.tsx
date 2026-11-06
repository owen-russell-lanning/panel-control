import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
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
import {
  LayoutSegmentContext,
  LayoutSegmentEditingContext,
} from "../segments/layout-segment.context";
import { LayoutSegment, SegmentType } from "../types";

interface Props {
  segments: LayoutSegment[];
  onRemoveSegment?: (segment: LayoutSegment) => void;
  hideScrollbar?: boolean;
  onMoveSegment?: (
    segmentId: string,
    gridColumn: number,
    gridRow: number
  ) => void;
  onSelectRenderer?: (segment: LayoutSegment) => void;
}

interface PendingDrag {
  pointerId: number;
  segmentId: string;
  clientX: number;
  clientY: number;
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
  timer: ReturnType<typeof setTimeout>;
}

interface DragPosition {
  clientX: number;
  clientY: number;
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
}

interface GridPosition {
  gridColumn: number;
  gridRow: number;
}

const LONG_PRESS_DELAY_MS = 350;
const DRAG_START_DISTANCE_PX = 8;
const EDGE_SCROLL_SIZE_PX = 64;

const getSegmentDefinition = (type: SegmentType): Segment | undefined =>
  SEGMENT_CATALOG.find((definition) => definition.id === type);

const DEFINITION_SIZE_SEGMENT_TYPES = new Set<SegmentType>([
  SegmentType.CpuCoreUsage,
  SegmentType.DiskUsage,
  SegmentType.CpuTemperature,
  SegmentType.GpuTemperature,
  SegmentType.GpuMemory,
  SegmentType.AppUsage,
  SegmentType.GameSummary,
  SegmentType.GameFrameTime,
  SegmentType.Game,
  SegmentType.GoToLayout,
  SegmentType.Music,
  SegmentType.MusicControl,
  SegmentType.NowPlayingControls,
  SegmentType.DiscordMicToggle,
  SegmentType.DiscordCurrentCall,
  SegmentType.MasterVolume,
  SegmentType.VolumeMixer,
]);

const METRIC_SEGMENT_TYPES = new Set<SegmentType>([
  SegmentType.DiskUsage,
  SegmentType.CpuTemperature,
  SegmentType.GpuTemperature,
  SegmentType.GpuMemory,
]);

const HEADERLESS_SEGMENT_TYPES = new Set<SegmentType>([
  ...METRIC_SEGMENT_TYPES,
  SegmentType.Game,
  SegmentType.GpuUsage,
  SegmentType.GameSummary,
  SegmentType.GameFrameTime,
  SegmentType.GoToLayout,
  SegmentType.MusicControl,
  SegmentType.NowPlayingControls,
  SegmentType.DiscordMicToggle,
  SegmentType.DiscordCurrentCall,
  SegmentType.MasterVolume,
  SegmentType.VolumeMixer,
]);

const getSegmentCellWidth = (segment: LayoutSegment): number => {
  const definition = getSegmentDefinition(segment.type);
  const useDefinitionSize = DEFINITION_SIZE_SEGMENT_TYPES.has(segment.type);
  return clampCellWidth(
    useDefinitionSize
      ? definition?.cellWidth ?? segment.cellWidth ?? 1
      : segment.cellWidth ?? definition?.cellWidth ?? 1
  );
};

const getSegmentCellHeight = (segment: LayoutSegment): number => {
  const definition = getSegmentDefinition(segment.type);
  const useDefinitionSize = DEFINITION_SIZE_SEGMENT_TYPES.has(segment.type);
  return clampCellHeight(
    useDefinitionSize
      ? definition?.cellHeight ?? segment.cellHeight ?? 1
      : segment.cellHeight ?? definition?.cellHeight ?? 1
  );
};

export function LayoutGrid({
  segments,
  onRemoveSegment,
  hideScrollbar = false,
  onMoveSegment,
  onSelectRenderer,
}: Props): React.JSX.Element {
  const gridRef = useRef<HTMLDivElement>(null);
  const pendingDragRef = useRef<PendingDrag | null>(null);
  const isDraggingRef = useRef(false);
  const suppressClickRef = useRef(false);
  const [draggingSegmentId, setDraggingSegmentId] = useState<string | null>(
    null
  );
  const dropPositionRef = useRef<GridPosition | null>(null);
  const pointerPositionRef = useRef<{ x: number; y: number } | null>(null);
  const [previewSegments, setPreviewSegments] = useState<
    LayoutSegment[] | null
  >(null);
  const [dragPosition, setDragPosition] = useState<DragPosition | null>(null);

  useEffect(() => {
    const handleTouchMove = (event: TouchEvent) => {
      if (isDraggingRef.current) {
        event.preventDefault();
      }
    };
    const cancelPendingDragOnMove = (event: PointerEvent) => {
      const pending = pendingDragRef.current;
      if (
        !pending ||
        event.pointerId !== pending.pointerId ||
        isDraggingRef.current
      ) {
        return;
      }
      if (
        Math.hypot(
          event.clientX - pending.clientX,
          event.clientY - pending.clientY
        ) > DRAG_START_DISTANCE_PX
      ) {
        clearTimeout(pending.timer);
        pendingDragRef.current = null;
      }
    };
    const cancelPendingDrag = (event: PointerEvent) => {
      const pending = pendingDragRef.current;
      if (
        pending &&
        event.pointerId === pending.pointerId &&
        !isDraggingRef.current
      ) {
        clearTimeout(pending.timer);
        pendingDragRef.current = null;
      }
    };
    window.addEventListener("touchmove", handleTouchMove, { passive: false });
    window.addEventListener("pointermove", cancelPendingDragOnMove);
    window.addEventListener("pointerup", cancelPendingDrag);
    window.addEventListener("pointercancel", cancelPendingDrag);
    return () => {
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("pointermove", cancelPendingDragOnMove);
      window.removeEventListener("pointerup", cancelPendingDrag);
      window.removeEventListener("pointercancel", cancelPendingDrag);
    };
  }, []);

  useLayoutEffect(() => {
    if (!draggingSegmentId) {
      return;
    }

    const getGridPositionAtPoint = (
      clientX: number,
      clientY: number
    ): GridPosition | null => {
      const grid = gridRef.current;
      const rect = grid?.getBoundingClientRect();
      const draggingSegment = segments.find(
        (segment) => segment.id === draggingSegmentId
      );
      if (
        !grid ||
        !rect ||
        !draggingSegment ||
        clientX < rect.left ||
        clientX > rect.right ||
        clientY < rect.top ||
        clientY > rect.bottom + EDGE_SCROLL_SIZE_PX
      ) {
        return null;
      }
      const style = window.getComputedStyle(grid);
      const paddingLeft = Number.parseFloat(style.paddingLeft);
      const paddingTop = Number.parseFloat(style.paddingTop);
      const columnGap = Number.parseFloat(style.columnGap);
      const rowGap = Number.parseFloat(style.rowGap);
      const contentWidth =
        grid.clientWidth -
        paddingLeft -
        Number.parseFloat(style.paddingRight);
      const columnWidth =
        (contentWidth - columnGap * (LAYOUT_GRID_COLUMNS - 1)) /
        LAYOUT_GRID_COLUMNS;
      const rowHeight = Number.parseFloat(
        style.getPropertyValue("--layout-cell-size")
      );
      const borderLeft = Number.parseFloat(style.borderLeftWidth);
      const borderTop = Number.parseFloat(style.borderTopWidth);
      const x =
        clientX - rect.left - borderLeft - paddingLeft + grid.scrollLeft;
      const y =
        clientY - rect.top - borderTop - paddingTop + grid.scrollTop;
      const column = Math.floor(x / (columnWidth + columnGap)) + 1;
      const row = Math.floor(y / (rowHeight + rowGap)) + 1;

      return {
        gridColumn: Math.max(
          1,
          Math.min(
            column,
            LAYOUT_GRID_COLUMNS - getSegmentCellWidth(draggingSegment) + 1
          )
        ),
        gridRow: Math.max(1, row),
      };
    };

    const updateDropPosition = (clientX: number, clientY: number) => {
      const position = getGridPositionAtPoint(clientX, clientY);
      if (
        !position ||
        (dropPositionRef.current?.gridColumn === position.gridColumn &&
          dropPositionRef.current.gridRow === position.gridRow)
      ) {
        return;
      }
      dropPositionRef.current = position;
      setPreviewSegments((current) =>
        (current ?? segments).map((segment) =>
          segment.id === draggingSegmentId
            ? {
                ...segment,
                gridColumn: position.gridColumn,
                gridRow: position.gridRow,
              }
            : segment
        )
      );
    };

    const handlePointerMove = (event: PointerEvent) => {
      const pending = pendingDragRef.current;
      if (!pending || event.pointerId !== pending.pointerId) {
        return;
      }
      pointerPositionRef.current = { x: event.clientX, y: event.clientY };
      setDragPosition((current) =>
        current
          ? { ...current, clientX: event.clientX, clientY: event.clientY }
          : current
      );
      updateDropPosition(event.clientX, event.clientY);
    };

    const finishDrag = (event: PointerEvent, shouldCommit: boolean) => {
      const pending = pendingDragRef.current;
      if (!pending || event.pointerId !== pending.pointerId) {
        return;
      }
      const hasMoved =
        Math.hypot(
          event.clientX - pending.clientX,
          event.clientY - pending.clientY
        ) > DRAG_START_DISTANCE_PX;
      const position = hasMoved
        ? getGridPositionAtPoint(event.clientX, event.clientY)
        : null;
      if (shouldCommit) {
        suppressClickRef.current = true;
        setTimeout(() => {
          suppressClickRef.current = false;
        }, 0);
      }
      if (shouldCommit && position) {
        onMoveSegment?.(
          pending.segmentId,
          position.gridColumn,
          position.gridRow
        );
      }
      pendingDragRef.current = null;
      isDraggingRef.current = false;
      dropPositionRef.current = null;
      pointerPositionRef.current = null;
      setDraggingSegmentId(null);
      setPreviewSegments(null);
      setDragPosition(null);
    };

    const handlePointerUp = (event: PointerEvent) => finishDrag(event, true);
    const handlePointerCancel = (event: PointerEvent) =>
      finishDrag(event, false);

    let animationFrame = 0;
    const autoScroll = () => {
      const grid = gridRef.current;
      const pointer = pointerPositionRef.current;
      if (grid && pointer) {
        const rect = grid.getBoundingClientRect();
        if (
          pointer.x >= rect.left &&
          pointer.x <= rect.right &&
          pointer.y > rect.bottom - EDGE_SCROLL_SIZE_PX &&
          pointer.y <= rect.bottom + EDGE_SCROLL_SIZE_PX
        ) {
          const ratio = Math.min(
            1,
            (pointer.y - (rect.bottom - EDGE_SCROLL_SIZE_PX)) /
              EDGE_SCROLL_SIZE_PX
          );
          grid.scrollTop += Math.ceil(ratio * 12);
        } else if (
          pointer.x >= rect.left &&
          pointer.x <= rect.right &&
          pointer.y < rect.top + EDGE_SCROLL_SIZE_PX &&
          pointer.y >= rect.top - EDGE_SCROLL_SIZE_PX
        ) {
          const ratio = Math.min(
            1,
            (rect.top + EDGE_SCROLL_SIZE_PX - pointer.y) /
              EDGE_SCROLL_SIZE_PX
          );
          grid.scrollTop -= Math.ceil(ratio * 12);
        }
        updateDropPosition(pointer.x, pointer.y);
      }
      animationFrame = window.requestAnimationFrame(autoScroll);
    };
    animationFrame = window.requestAnimationFrame(autoScroll);
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerCancel);
    return () => {
      window.cancelAnimationFrame(animationFrame);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerCancel);
    };
  }, [draggingSegmentId, onMoveSegment, segments]);

  useEffect(
    () => () => {
      if (pendingDragRef.current) {
        clearTimeout(pendingDragRef.current.timer);
      }
    },
    []
  );

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!onMoveSegment || event.button !== 0 || pendingDragRef.current) {
      return;
    }
    if (
      (event.target as HTMLElement).closest(
        "input:not(:disabled), select:not(:disabled), textarea:not(:disabled)"
      )
    ) {
      return;
    }
    const segmentElement = (event.target as HTMLElement).closest<HTMLElement>(
      "[data-layout-segment-id]"
    );
    const segmentId = segmentElement?.dataset.layoutSegmentId;
    if (!segmentId || !segmentElement) {
      return;
    }
    const rect = segmentElement.getBoundingClientRect();
    const pending: PendingDrag = {
      pointerId: event.pointerId,
      segmentId,
      clientX: event.clientX,
      clientY: event.clientY,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
      width: rect.width,
      height: rect.height,
      timer: setTimeout(() => {
        if (pendingDragRef.current === pending) {
          isDraggingRef.current = true;
          setDraggingSegmentId(segmentId);
          dropPositionRef.current = null;
          pointerPositionRef.current = {
            x: pending.clientX,
            y: pending.clientY,
          };
          setPreviewSegments(segments);
          setDragPosition({
            clientX: pending.clientX,
            clientY: pending.clientY,
            offsetX: pending.offsetX,
            offsetY: pending.offsetY,
            width: pending.width,
            height: pending.height,
          });
        }
      }, LONG_PRESS_DELAY_MS),
    };
    pendingDragRef.current = pending;
  };

  const handlePointerEnd = (event: React.PointerEvent<HTMLDivElement>) => {
    const pending = pendingDragRef.current;
    if (
      pending &&
      event.pointerId === pending.pointerId &&
      !isDraggingRef.current
    ) {
      clearTimeout(pending.timer);
      pendingDragRef.current = null;
      dropPositionRef.current = null;
      pointerPositionRef.current = null;
      setPreviewSegments(null);
      setDragPosition(null);
    }
  };

  const displayedSegments = previewSegments ?? segments;
  const draggingSegment = segments.find(
    (segment) => segment.id === draggingSegmentId
  );
  const draggingDefinition = draggingSegment
    ? getSegmentDefinition(draggingSegment.type)
    : undefined;
  const DraggingIcon = draggingDefinition?.icon;

  return (
    <div
      ref={gridRef}
      className={`layout-grid ${hideScrollbar ? "scrollbar-hidden" : ""} ${
        onMoveSegment ? "layout-grid-editing" : ""
      } ${draggingSegmentId ? "dragging-segment" : ""}`}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onDragStart={(event) => {
        if (onMoveSegment) {
          event.preventDefault();
        }
      }}
      onClickCapture={(event) => {
        if (suppressClickRef.current) {
          event.preventDefault();
          event.stopPropagation();
          suppressClickRef.current = false;
        }
      }}
      style={
        {
          "--layout-grid-columns": LAYOUT_GRID_COLUMNS,
        } as React.CSSProperties
      }
    >
      {displayedSegments.map((segment) => {
        const definition = getSegmentDefinition(segment.type);
        const renderer = resolveSegmentRenderer(definition, segment);
        const segmentName = definition?.name ?? segment.type;
        const cellWidth = getSegmentCellWidth(segment);
        const cellHeight = getSegmentCellHeight(segment);
        const SegmentIcon = definition?.icon;
        const SegmentComponent = renderer?.component;
        const renderers = definition?.renderers ?? [];
        const canChangeRenderer = Boolean(onSelectRenderer && renderers.length > 1);
        const isDragging = draggingSegmentId === segment.id;
        const isMetricSegment = METRIC_SEGMENT_TYPES.has(segment.type);
        const isFullBar =
          renderer?.id === "full-bar" &&
          (isMetricSegment || segment.type === SegmentType.MasterVolume);
        const isRegularBar = isMetricSegment && !isFullBar;

        return (
          <div
            key={segment.id}
            data-layout-segment-id={segment.id}
            className={`layout-grid-segment settings-panel ${
              isFullBar ? `${segment.type}-full-segment` : ""
            } ${isRegularBar ? `${segment.type}-bar-segment` : ""} ${
              renderer?.id === "artwork-background"
                ? "music-artwork-background-segment"
                : ""
            } ${
              onMoveSegment ? "segment-draggable" : ""
            } ${canChangeRenderer ? "renderer-selectable" : ""} ${
              isDragging ? "dragging drag-placeholder" : ""
            }`}
            role={canChangeRenderer ? "group" : undefined}
            tabIndex={canChangeRenderer ? 0 : undefined}
            title={onMoveSegment ? "Hold and drag to reposition" : undefined}
            aria-label={
              canChangeRenderer ? `Change renderer for ${segmentName}` : undefined
            }
            style={{
              gridColumn: segment.gridColumn
                ? `${segment.gridColumn} / span ${cellWidth}`
                : `span ${cellWidth}`,
              gridRow: segment.gridRow
                ? `${segment.gridRow} / span ${cellHeight}`
                : `span ${cellHeight}`,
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
            {!HEADERLESS_SEGMENT_TYPES.has(segment.type) &&
              renderer?.id !== "artwork-background" && (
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
                <LayoutSegmentEditingContext.Provider value={Boolean(onMoveSegment)}>
                  <SegmentComponent />
                </LayoutSegmentEditingContext.Provider>
              </LayoutSegmentContext.Provider>
            )}
          </div>
        );
      })}
      {draggingSegment && dragPosition && (
        <div
          className="layout-grid-drag-preview settings-panel"
          style={{
            left: dragPosition.clientX - dragPosition.offsetX,
            top: dragPosition.clientY - dragPosition.offsetY,
            width: dragPosition.width,
            height: dragPosition.height,
          }}
        >
          {DraggingIcon && (
            <DraggingIcon size={16} className="text-body-secondary" />
          )}
          <span className="fw-medium text-body text-truncate">
            {draggingDefinition?.name ?? draggingSegment.type}
          </span>
        </div>
      )}
    </div>
  );
}
