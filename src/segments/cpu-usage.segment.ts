import type { ComponentType } from "react";
import { Cpu } from "react-bootstrap-icons";
import { CpuUsageWidget } from "./cpu-usage.widget";
import { Segment, SegmentCategory } from "./segment";

export class CpuUsageSegment extends Segment {
  public readonly id = "cpu-usage";
  public readonly category: SegmentCategory = "widgets";
  public readonly name = "Cpu usage";
  public readonly icon = Cpu;
  public readonly component: ComponentType = CpuUsageWidget;
  public readonly cellWidth = 2;
  public readonly cellHeight = 4;
}
