import { MusicPlayer } from "react-bootstrap-icons";
import { SegmentType } from "../../shared/types";
import { MusicControlWidget } from "./music-control.widget";
import { Segment, SegmentCategory, SegmentRenderer } from "./segment";

export class MusicControlSegment extends Segment {
  public readonly id = SegmentType.MusicControl;
  public readonly category: SegmentCategory = "actions";
  public readonly name = "Music Controls";
  public readonly icon = MusicPlayer;
  public readonly renderers: SegmentRenderer[] = [
    { id: "default", name: "Default", component: MusicControlWidget },
  ];
  public readonly cellWidth = 2;
  public readonly cellHeight = 2;
}
