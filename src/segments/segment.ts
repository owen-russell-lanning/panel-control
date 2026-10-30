import type { ComponentType } from "react";
import { Icon } from "react-bootstrap-icons";
import { LayoutSegment, SegmentType } from "../types";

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
