import { Memory } from "react-bootstrap-icons";
import { SegmentType } from "../../shared/types";
import { MemoryUsageGaugeRenderer } from "./memory-usage-gauge.renderer";
import { MemoryUsageWidget } from "./memory-usage.widget";
import { Segment, SegmentCategory, SegmentRenderer } from "./segment";

export class MemoryUsageSegment extends Segment {
  public readonly id = SegmentType.MemoryUsage;
  public readonly category: SegmentCategory = "widgets";
  public readonly name = "Memory usage";
  public readonly icon = Memory;
  public readonly renderers: SegmentRenderer[] = [
    { id: "number", name: "Number", component: MemoryUsageWidget },
    { id: "gauge", name: "Gauge", component: MemoryUsageGaugeRenderer },
  ];
  public readonly cellWidth = 2;
  public readonly cellHeight = 4;
}