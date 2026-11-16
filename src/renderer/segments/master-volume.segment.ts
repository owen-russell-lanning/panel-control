import { VolumeUpFill } from "react-bootstrap-icons";
import { SegmentType } from "../../shared/types";
import { MasterVolumeFullBarRenderer } from "./master-volume-full-bar.renderer";
import { MasterVolumeWidget } from "./master-volume.widget";
import { Segment, SegmentCategory, SegmentRenderer } from "./segment";

export class MasterVolumeSegment extends Segment {
  public readonly id = SegmentType.MasterVolume;
  public readonly category: SegmentCategory = "actions";
  public readonly name = "Master Volume";
  public readonly icon = VolumeUpFill;
  public readonly renderers: SegmentRenderer[] = [
    { id: "default", name: "Slider", component: MasterVolumeWidget },
    { id: "full-bar", name: "Full bar", component: MasterVolumeFullBarRenderer },
  ];
  public readonly cellWidth = 4;
  public readonly cellHeight = 1;
}
