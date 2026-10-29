import type { ComponentType } from "react";
import { Icon } from "react-bootstrap-icons";

export type SegmentCategory = "actions" | "widgets";

export abstract class Segment {
  public abstract readonly id: string;
  public abstract readonly category: SegmentCategory;
  public abstract readonly name: string;
  public abstract readonly icon: Icon;
  public readonly component?: ComponentType;
  public readonly cellWidth: number = 1;
  public readonly cellHeight: number = 1;
}
