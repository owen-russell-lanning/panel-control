import { Cpu } from "react-bootstrap-icons";
import { CpuUsageGaugeRenderer } from "./cpu-usage-gauge.renderer";
import { Segment, SegmentCategory, SegmentRenderer } from "./segment";

export class CpuUsageSegment extends Segment {
  public readonly id = "cpu-usage";
  public readonly category: SegmentCategory = "widgets";
  public readonly name = "CPU";
  public readonly icon = Cpu;
  public readonly defaultRendererId = "gauge";
  public readonly renderers: SegmentRenderer[] = [
    { id: "gauge", name: "CPU summary", component: CpuUsageGaugeRenderer },
  ];
  public readonly cellWidth = 2;
  public readonly cellHeight = 4;
}
