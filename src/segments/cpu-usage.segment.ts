import { Cpu } from "react-bootstrap-icons";
import { CpuUsageGaugeRenderer } from "./cpu-usage-gauge.renderer";
import { CpuUsageWidget } from "./cpu-usage.widget";
import { Segment, SegmentCategory, SegmentRenderer } from "./segment";

export class CpuUsageSegment extends Segment {
  public readonly id = "cpu-usage";
  public readonly category: SegmentCategory = "widgets";
  public readonly name = "Cpu usage";
  public readonly icon = Cpu;
  public readonly renderers: SegmentRenderer[] = [
    { id: "number", name: "Number", component: CpuUsageWidget },
    { id: "gauge", name: "Gauge", component: CpuUsageGaugeRenderer },
  ];
  public readonly cellWidth = 2;
  public readonly cellHeight = 4;
}
