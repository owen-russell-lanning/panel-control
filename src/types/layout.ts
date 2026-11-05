import { SegmentType } from "./segment-type";

export type LayoutBackground = "current-game";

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
}

export interface Layout {
  id: string;
  name: string;
  segments: LayoutSegment[];
  background?: LayoutBackground;
  theme?: LayoutThemeSettings;
}
