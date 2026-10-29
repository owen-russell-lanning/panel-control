export interface LayoutSegment {
  id: string;
  type: string;
  rendererId?: string;
  diskId?: string;
  gpuId?: string;
  cellWidth: number;
  cellHeight: number;
  gridColumn?: number;
  gridRow?: number;
}

export interface Layout {
  id: string;
  name: string;
  segments: LayoutSegment[];
}
