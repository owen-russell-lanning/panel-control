import React, { useEffect, useLayoutEffect, useRef, useState, useMemo } from "react";
import { XLg } from "react-bootstrap-icons";
import {
  LAYOUT_GRID_COLUMNS,
  LAYOUT_GRID_ROWS,
  clampCellHeight,
  clampCellWidth,
  clampResizedCellHeight,
  clampResizedCellWidth,
} from "../../shared/constants/layout-grid";
import {
  SEGMENT_CATALOG,
  Segment,
  resolveSegmentRenderer,
} from "../segments";
import {
  LayoutSegmentContext,
  LayoutSegmentEditingContext,
} from "../segments/layout-segment.context";
import { LayoutSegment, SegmentType } from "../../shared/types";

interface Props {
  segments: LayoutSegment[];
  onRemoveSegment?: (segment: LayoutSegment) => void;
  hideScrollbar?: boolean;
  onMoveSegment?: (
    segmentId: string,
    gridColumn: number,
    gridRow: number
  ) => void;
  onResizeSegment?: (
    segmentId: string,
    cellWidth: number,
    cellHeight: number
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

interface PendingResize {
  pointerId: number;
  segmentId: string;
  clientX: number;
  clientY: number;
  startWidth: number;
  startHeight: number;
  minWidth: number;
  maxWidth: number;
  minHeight: number;
  maxHeight: number;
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
  SegmentType.System,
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
  onResizeSegment,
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

  const pendingResizeRef = useRef<PendingResize | null>(null);
  const [resizePreview, setResizePreview] = useState<{
    segmentId: string;
    cellWidth: number;
    cellHeight: number;
  } | null>(null);

  const beginDrag = (
    pending: PendingDrag,
    clientX = pending.clientX,
    clientY = pending.clientY
  ) => {
    if (pendingDragRef.current !== pending || isDraggingRef.current) {
      return;
    }
    clearTimeout(pending.timer);
    gridRef.current?.setPointerCapture(pending.pointerId);
    isDraggingRef.current = true;
    setDraggingSegmentId(pending.segmentId);
    dropPositionRef.current = null;
    pointerPositionRef.current = {
      x: clientX,
      y: clientY,
    };
    setPreviewSegments(segments);
    setDragPosition({
      clientX,
      clientY,
      offsetX: pending.offsetX,
      offsetY: pending.offsetY,
      width: pending.width,
      height: pending.height,
    });
  };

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
      const distance = Math.hypot(
        event.clientX - pending.clientX,
        event.clientY - pending.clientY
      );
      if (event.pointerType !== "touch" && distance > DRAG_START_DISTANCE_PX) {
        beginDrag(pending, event.clientX, event.clientY);
      } else if (
        event.pointerType === "touch" &&
        distance > DRAG_START_DISTANCE_PX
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
  }, [segments]);

  useEffect(() => {
    const getResizedSize = (
      pending: PendingResize,
      clientX: number,
      clientY: number
    ) => {
      const grid = gridRef.current;
      if (!grid) {
        return {
          cellWidth: pending.startWidth,
          cellHeight: pending.startHeight,
        };
      }
      const style = window.getComputedStyle(grid);
      const columnGap = Number.parseFloat(style.columnGap);
      const rowGap = Number.parseFloat(style.rowGap);
      const contentWidth =
        grid.clientWidth -
        Number.parseFloat(style.paddingLeft) -
        Number.parseFloat(style.paddingRight);
      const cellWidth =
        (contentWidth - columnGap * (LAYOUT_GRID_COLUMNS - 1)) /
        LAYOUT_GRID_COLUMNS;
      const cellHeight = Number.parseFloat(
        style.getPropertyValue("--layout-cell-size")
      );
      return {
        cellWidth: clampResizedCellWidth(
          pending.startWidth +
            Math.round((clientX - pending.clientX) / (cellWidth + columnGap)),
          pending.minWidth,
          pending.maxWidth
        ),
        cellHeight: clampResizedCellHeight(
          pending.startHeight +
            Math.round((clientY - pending.clientY) / (cellHeight + rowGap)),
          pending.minHeight,
          pending.maxHeight
        ),
      };
    };

    const handleResizeMove = (event: PointerEvent) => {
      const pending = pendingResizeRef.current;
      if (!pending || event.pointerId !== pending.pointerId) {
        return;
      }
      const size = getResizedSize(pending, event.clientX, event.clientY);
      setResizePreview({ segmentId: pending.segmentId, ...size });
    };

    const finishResize = (event: PointerEvent, shouldCommit: boolean) => {
      const pending = pendingResizeRef.current;
      if (!pending || event.pointerId !== pending.pointerId) {
        return;
      }
      pendingResizeRef.current = null;
      setResizePreview(null);
      if (!shouldCommit) {
        return;
      }
      const size = getResizedSize(pending, event.clientX, event.clientY);
      if (
        size.cellWidth !== pending.startWidth ||
        size.cellHeight !== pending.startHeight
      ) {
        suppressClickRef.current = true;
        setTimeout(() => {
          suppressClickRef.current = false;
        }, 0);
        onResizeSegment?.(pending.segmentId, size.cellWidth, size.cellHeight);
      }
    };

    const handlePointerUp = (event: PointerEvent) => finishResize(event, true);
    const handlePointerCancel = (event: PointerEvent) =>
      finishResize(event, false);

    window.addEventListener("pointermove", handleResizeMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerCancel);
    return () => {
      window.removeEventListener("pointermove", handleResizeMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerCancel);
    };
  }, [onResizeSegment]);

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
    if (
      !onMoveSegment ||
      event.button !== 0 ||
      pendingDragRef.current ||
      pendingResizeRef.current
    ) {
      return;
    }
    const targetElement = event.target as HTMLElement;
    const resizeHandle = targetElement.closest(
      ".layout-grid-segment-resize-handle"
    );
    if (resizeHandle && onResizeSegment) {
      const segmentElement =
        resizeHandle.closest<HTMLElement>("[data-layout-segment-id]");
      const segment = segments.find(
        (candidate) => candidate.id === segmentElement?.dataset.layoutSegmentId
      );
      const definition = segment && getSegmentDefinition(segment.type);
      if (!segment || !definition) {
        return;
      }
      const minWidth = definition.minCellWidth ?? definition.cellWidth;
      const maxWidth = Math.min(
        definition.maxCellWidth ?? LAYOUT_GRID_COLUMNS,
        LAYOUT_GRID_COLUMNS - (segment.gridColumn ?? 1) + 1
      );
      const minHeight = definition.minCellHeight ?? definition.cellHeight;
      const maxHeight = definition.maxCellHeight ?? LAYOUT_GRID_ROWS;
      pendingResizeRef.current = {
        pointerId: event.pointerId,
        segmentId: segment.id,
        clientX: event.clientX,
        clientY: event.clientY,
        startWidth: getSegmentCellWidth(segment),
        startHeight: getSegmentCellHeight(segment),
        minWidth,
        maxWidth,
        minHeight,
        maxHeight,
      };
      setResizePreview({
        segmentId: segment.id,
        cellWidth: getSegmentCellWidth(segment),
        cellHeight: getSegmentCellHeight(segment),
      });
      event.preventDefault();
      (resizeHandle as HTMLButtonElement).setPointerCapture(event.pointerId);
      return;
    }

    if (
      targetElement.closest(
        "input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a, .layout-grid-segment-resize-handle"
      )
    ) {
      return;
    }
    const segmentElement = targetElement.closest<HTMLElement>(
      "[data-layout-segment-id]"
    );
    const segmentId = segmentElement?.dataset.layoutSegmentId;
    if (!segmentElement || !segmentId) {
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
      timer: setTimeout(() => beginDrag(pending), LONG_PRESS_DELAY_MS),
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

  const maxRow = useMemo(() => {
    let max = 0;
    for (const segment of displayedSegments) {
      const cellHeight =
        resizePreview?.segmentId === segment.id
          ? resizePreview.cellHeight
          : getSegmentCellHeight(segment);
      const row = (segment.gridRow ?? 1) + cellHeight - 1;
      if (row > max) max = row;
    }
    return max;
  }, [displayedSegments, resizePreview]);

  const getSegmentCellHeightMemo = (segment: LayoutSegment): number => {
    return resizePreview?.segmentId === segment.id
      ? resizePreview.cellHeight
      : getSegmentCellHeight(segment);
  };

  const getSegmentCellWidthMemo = (segment: LayoutSegment): number => {
    return resizePreview?.segmentId === segment.id
      ? resizePreview.cellWidth
      : getSegmentCellWidth(segment);
  };

  const shouldStretchToEdges = (segment: LayoutSegment): { left: boolean; right: boolean; top: boolean; bottom: boolean } => {
    if (segment.type !== SegmentType.NowPlayingControls) {
      return { left: false, right: false, top: false, bottom: false };
    }
    const cellHeight = getSegmentCellHeightMemo(segment);
    const cellWidth = getSegmentCellWidthMemo(segment);
    const gridRow = segment.gridRow ?? 1;
    const gridColumn = segment.gridColumn ?? 1;
    const endsAtRow = gridRow + cellHeight - 1;
    const endsAtColumn = gridColumn + cellWidth - 1;

    const isFullHeight = endsAtRow >= maxRow && gridRow === 1;
    const isFullWidth = endsAtColumn >= LAYOUT_GRID_COLUMNS && gridColumn === 1;
    const isLeftEdge = gridColumn === 1;
    const isRightEdge = endsAtColumn >= LAYOUT_GRID_COLUMNS;
    const isTopEdge = gridRow === 1;
    const isBottomEdge = endsAtRow >= maxRow;

    const stretchLeft = isFullHeight && isLeftEdge;
    const stretchRight = isFullHeight && isRightEdge;

    return {
      left: stretchLeft,
      right: stretchRight,
      top: (stretchLeft || stretchRight) && isTopEdge,
      bottom: (stretchLeft || stretchRight) && isBottomEdge,
    };
  };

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
        const cellWidth =
          resizePreview?.segmentId === segment.id
            ? resizePreview.cellWidth
            : getSegmentCellWidth(segment);
        const cellHeight =
          resizePreview?.segmentId === segment.id
            ? resizePreview.cellHeight
            : getSegmentCellHeight(segment);
        const SegmentIcon = definition?.icon;
        const SegmentComponent = renderer?.component;
        const renderers = definition?.renderers ?? [];
        const canChangeRenderer = Boolean(onSelectRenderer && renderers.length > 1);
        const canResizeSegment = Boolean(
          onResizeSegment &&
            (definition?.minCellWidth !== undefined ||
              definition?.maxCellWidth !== undefined ||
              definition?.minCellHeight !== undefined ||
              definition?.maxCellHeight !== undefined)
        );
        const isDragging = draggingSegmentId === segment.id;
        const isMetricSegment = METRIC_SEGMENT_TYPES.has(segment.type);
        const isFullBar =
          renderer?.id === "full-bar" &&
          (isMetricSegment || segment.type === SegmentType.MasterVolume);
        const isRegularBar = isMetricSegment && !isFullBar;
        const stretchEdges = shouldStretchToEdges(segment);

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
            } ${stretchEdges.left ? "stretch-left" : ""} ${
              stretchEdges.right ? "stretch-right" : ""
            } ${stretchEdges.top ? "stretch-top" : ""} ${
              stretchEdges.bottom ? "stretch-bottom" : ""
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
              <>
                <LayoutSegmentContext.Provider value={segment}>
                  <LayoutSegmentEditingContext.Provider value={Boolean(onMoveSegment)}>
                    <SegmentComponent />
                  </LayoutSegmentEditingContext.Provider>
                </LayoutSegmentContext.Provider>

                {canResizeSegment && (
                  <button
                    type="button"
                    className={`layout-grid-segment-resize-handle ${
                      resizePreview?.segmentId === segment.id ? "resizing" : ""
                    }`}
                    aria-label={`Resize ${segmentName}`}
                    title="Drag to resize"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      <path d="M5 15 15 5M10 15l5-5M15 10v5h-5" />
                    </svg>
                  </button>
                )}
              </>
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
