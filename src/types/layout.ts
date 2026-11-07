import { SegmentType } from "./segment-type";

export type LayoutBackground = "current-game" | "loading-app";

export interface LayoutThemeSettings {
  dynamicHighlightColor?: boolean;
}

export interface LayoutSegment {
  id: string;
  type: SegmentType;
  rendererId?: string;
  diskId?: string;
  gpuId?: string;
  layoutId?: string;
  label?: string;
  cellWidth: number;
  cellHeight: number;
  gridColumn?: number;
  gridRow?: number;
  /** Minimum cell width the segment can be resized to (1-8) */
  minCellWidth?: number;
  /** Maximum cell width the segment can be resized to (1-8) */
  maxCellWidth?: number;
  /** Minimum cell height the segment can be resized to (1-N) */
  minCellHeight?: number;
  /** Maximum cell height the segment can be resized to */
  maxCellHeight?: number;
}

export interface Layout {
  id: string;
  name: string;
  segments: LayoutSegment[];
  background?: LayoutBackground;
  theme?: LayoutThemeSettings;
}
