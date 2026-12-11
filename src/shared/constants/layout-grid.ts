export const LAYOUT_GRID_COLUMNS = 8;
export const LAYOUT_GRID_ROWS = 6;

export const clampCellWidth = (width: number): number =>
  Math.max(1, Math.min(width, LAYOUT_GRID_COLUMNS));

export const clampCellHeight = (height: number): number => Math.max(1, height);

/** Clamp width between min and max cell widths */
export const clampResizedCellWidth = (
  width: number,
  minWidth: number,
  maxWidth: number
): number => {
  return Math.max(minWidth, Math.min(width, maxWidth));
};

/** Clamp height between min and max cell heights */
export const clampResizedCellHeight = (
  height: number,
  minHeight: number,
  maxHeight?: number
): number => {
  return Math.max(minHeight, Math.min(height, maxHeight ?? Infinity));
};
