import { ThermometerHalf } from "react-bootstrap-icons";
import { SegmentType } from "../../shared/types";
import { CpuTemperatureFullBarRenderer } from "./cpu-temperature-full-bar.renderer";
import { CpuTemperatureWidget } from "./cpu-temperature.widget";
import { Segment, SegmentCategory, SegmentRenderer } from "./segment";

export class CpuTemperatureSegment extends Segment {
  public readonly id = SegmentType.CpuTemperature;
  public readonly category: SegmentCategory = "widgets";
  public readonly name = "CPU temperature";
  public readonly icon = ThermometerHalf;
  public readonly renderers: SegmentRenderer[] = [
    { id: "bar", name: "Bar", component: CpuTemperatureWidget },
    {
      id: "full-bar",
      name: "Full bar",
      component: CpuTemperatureFullBarRenderer,
    },
  ];
  public readonly cellWidth = 2;
  public readonly cellHeight = 1;
}
