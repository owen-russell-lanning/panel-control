import type { ComponentType } from "react";
import { Icon } from "react-bootstrap-icons";
import { LayoutSegment, SegmentType } from "../../shared/types";

export type SegmentCategory = "actions" | "widgets";

export interface SegmentRenderer {
  id: string;
  name: string;
  icon?: Icon;
  component: ComponentType;
}

export abstract class Segment {
  public abstract readonly id: SegmentType;
  public abstract readonly category: SegmentCategory;
  public abstract readonly name: string;
  public abstract readonly icon: Icon;
  public readonly renderers: SegmentRenderer[] = [];
  public readonly defaultRendererId?: string;
  public readonly cellWidth: number = 1;
  public readonly cellHeight: number = 1;
  /** Minimum cell width the segment can be resized to (1-8) */
  public readonly minCellWidth?: number;
  /** Maximum cell width the segment can be resized to (1-8) */
  public readonly maxCellWidth?: number;
  /** Minimum cell height the segment can be resized to (1-N) */
  public readonly minCellHeight?: number;
  /** Maximum cell height the segment can be resized to */
  public readonly maxCellHeight?: number;
}

export function resolveSegmentRenderer(
  definition: Segment | undefined,
  segment: LayoutSegment
): SegmentRenderer | undefined {
  if (!definition) {
    return undefined;
  }
  const rendererId = segment.rendererId ?? definition.defaultRendererId;
  return (
    definition.renderers.find((renderer) => renderer.id === rendererId) ??
    definition.renderers[0]
  );
}
