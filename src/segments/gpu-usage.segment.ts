import { GpuCard } from "react-bootstrap-icons";
import { GpuUsageGaugeRenderer } from "./gpu-usage-gauge.renderer";
import { GpuUsageWidget } from "./gpu-usage.widget";
import { Segment, SegmentCategory, SegmentRenderer } from "./segment";

export class GpuUsageSegment extends Segment {
  public readonly id = "gpu-usage";
  public readonly category: SegmentCategory = "widgets";
  public readonly name = "GPU usage";
  public readonly icon = GpuCard;
  public readonly renderers: SegmentRenderer[] = [
    { id: "number", name: "Number", component: GpuUsageWidget },
    { id: "gauge", name: "Gauge", component: GpuUsageGaugeRenderer },
  ];
  public readonly cellWidth = 2;
  public readonly cellHeight = 4;
}
