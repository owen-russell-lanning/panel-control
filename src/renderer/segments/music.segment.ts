import { MusicNoteBeamed } from "react-bootstrap-icons";
import { SegmentType } from "../../shared/types";
import { MusicWidget } from "./music.widget";
import { Segment, SegmentCategory, SegmentRenderer } from "./segment";

export class MusicSegment extends Segment {
  public readonly id = SegmentType.Music;
  public readonly category: SegmentCategory = "widgets";
  public readonly name = "Now Playing";
  public readonly icon = MusicNoteBeamed;
  public readonly renderers: SegmentRenderer[] = [
    { id: "default", name: "Default", component: MusicWidget },
  ];
  public readonly cellWidth = 2;
  public readonly cellHeight = 2;
}
