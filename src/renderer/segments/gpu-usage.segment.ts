import { GpuCard } from "react-bootstrap-icons";
import { SegmentType } from "../../shared/types";
import { GpuUsageGaugeRenderer } from "./gpu-usage-gauge.renderer";
import { Segment, SegmentCategory, SegmentRenderer } from "./segment";

export class GpuUsageSegment extends Segment {
  public readonly id = SegmentType.GpuUsage;
  public readonly category: SegmentCategory = "widgets";
  public readonly name = "GPU";
  public readonly icon = GpuCard;
  public readonly defaultRendererId = "gauge";
  public readonly renderers: SegmentRenderer[] = [
    { id: "gauge", name: "GPU summary", component: GpuUsageGaugeRenderer },
  ];
  public readonly cellWidth = 2;
  public readonly cellHeight = 4;
}
