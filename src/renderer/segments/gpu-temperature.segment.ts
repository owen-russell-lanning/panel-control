import { GpuCard } from "react-bootstrap-icons";
import { SegmentType } from "../../shared/types";
import { GpuTemperatureFullBarRenderer } from "./gpu-temperature-full-bar.renderer";
import { GpuTemperatureWidget } from "./gpu-temperature.widget";
import { Segment, SegmentCategory, SegmentRenderer } from "./segment";

export class GpuTemperatureSegment extends Segment {
  public readonly id = SegmentType.GpuTemperature;
  public readonly category: SegmentCategory = "widgets";
  public readonly name = "GPU temperature";
  public readonly icon = GpuCard;
  public readonly renderers: SegmentRenderer[] = [
    { id: "bar", name: "Bar", component: GpuTemperatureWidget },
    {
      id: "full-bar",
      name: "Full bar",
      component: GpuTemperatureFullBarRenderer,
    },
  ];
  public readonly cellWidth = 2;
  public readonly cellHeight = 1;
}
