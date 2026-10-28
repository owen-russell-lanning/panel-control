import { Cpu } from "react-bootstrap-icons";
import { Segment, SegmentCategory } from "./segment";

export class CpuUsageSegment extends Segment {
  public readonly id = "cpu-usage";
  public readonly category: SegmentCategory = "widgets";
  public readonly name = "Cpu usage";
  public readonly icon = Cpu;
  public readonly cellWidth = 2;
  public readonly cellHeight = 4;
}
