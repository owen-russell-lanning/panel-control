import { ChevronRight } from "react-bootstrap-icons";
import { SegmentType } from "../../shared/types";
import { VolumeMixerAction } from "./volume-mixer.action";
import { Segment, SegmentCategory, SegmentRenderer } from "./segment";

export class VolumeMixerSegment extends Segment {
  public readonly id = SegmentType.VolumeMixer;
  public readonly category: SegmentCategory = "actions";
  public readonly name = "Volume Mixer";
  public readonly icon = ChevronRight;
  public readonly renderers: SegmentRenderer[] = [
    { id: "default", name: "Default", component: VolumeMixerAction },
  ];
  public readonly cellWidth = 1;
  public readonly cellHeight = 1;
}
