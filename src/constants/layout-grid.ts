export const LAYOUT_GRID_COLUMNS = 8;

export const clampCellWidth = (width: number): number =>
  Math.max(1, Math.min(width, LAYOUT_GRID_COLUMNS));

export const clampCellHeight = (height: number): number => Math.max(1, height);
