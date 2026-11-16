import { Memory } from "react-bootstrap-icons";
import { SegmentType } from "../../shared/types";
import { GpuMemoryFullBarRenderer } from "./gpu-memory-full-bar.renderer";
import { GpuMemoryWidget } from "./gpu-memory.widget";
import { Segment, SegmentCategory, SegmentRenderer } from "./segment";

export class GpuMemorySegment extends Segment {
  public readonly id = SegmentType.GpuMemory;
  public readonly category: SegmentCategory = "widgets";
  public readonly name = "GPU memory";
  public readonly icon = Memory;
  public readonly renderers: SegmentRenderer[] = [
    { id: "bar", name: "Bar", component: GpuMemoryWidget },
    {
      id: "full-bar",
      name: "Full bar",
      component: GpuMemoryFullBarRenderer,
    },
  ];
  public readonly cellWidth = 2;
  public readonly cellHeight = 1;
}
