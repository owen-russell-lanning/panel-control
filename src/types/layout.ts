export interface LayoutSegment {
  id: string;
  type: string;
  rendererId?: string;
  diskId?: string;
  cellWidth: number;
  cellHeight: number;
}

export interface Layout {
  id: string;
  name: string;
  segments: LayoutSegment[];
}
