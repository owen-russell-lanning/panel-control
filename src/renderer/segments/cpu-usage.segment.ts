import { Cpu } from "react-bootstrap-icons";
import { SegmentType } from "../../shared/types";
import { CpuUsageGaugeRenderer } from "./cpu-usage-gauge.renderer";
import { CpuUsageBarRenderer } from "./cpu-usage-bar.renderer";
import { Segment, SegmentCategory, SegmentRenderer } from "./segment";

export class CpuUsageSegment extends Segment {
  public readonly id = SegmentType.CpuUsage;
  public readonly category: SegmentCategory = "widgets";
  public readonly name = "CPU";
  public readonly icon = Cpu;
  public readonly defaultRendererId = "gauge";
  public readonly renderers: SegmentRenderer[] = [
    { id: "gauge", name: "CPU summary", component: CpuUsageGaugeRenderer },
    { id: "bar", name: "Bar", component: CpuUsageBarRenderer },
  ];
  public readonly cellWidth = 2;
  public readonly cellHeight = 4;
}
