import { Cpu } from "react-bootstrap-icons";
import { CpuCoreUsageHeatmapRenderer } from "./cpu-core-usage-heatmap.renderer";
import { Segment, SegmentCategory, SegmentRenderer } from "./segment";

export class CpuCoreUsageSegment extends Segment {
  public readonly id = "cpu-core-usage";
  public readonly category: SegmentCategory = "widgets";
  public readonly name = "CPU core usage";
  public readonly icon = Cpu;
  public readonly defaultRendererId = "heatmap";
  public readonly renderers: SegmentRenderer[] = [
    { id: "heatmap", name: "Heatmap", component: CpuCoreUsageHeatmapRenderer },
  ];
  public readonly cellWidth = 2;
  public readonly cellHeight = 4;
}