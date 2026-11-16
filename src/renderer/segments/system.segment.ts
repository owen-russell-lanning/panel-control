import { MotherboardFill } from "react-bootstrap-icons";
import { SegmentType } from "../../shared/types";
import { SystemGaugeRenderer } from "./system-gauge.renderer";
import { Segment, SegmentCategory, SegmentRenderer } from "./segment";

export class SystemSegment extends Segment {
  public readonly id = SegmentType.System;
  public readonly category: SegmentCategory = "widgets";
  public readonly name = "System";
  public readonly icon = MotherboardFill;
  public readonly defaultRendererId = "gauge";
  public readonly renderers: SegmentRenderer[] = [
    { id: "gauge", name: "System summary", component: SystemGaugeRenderer },
  ];
  public readonly cellWidth = 2;
  public readonly cellHeight = 4;
}
