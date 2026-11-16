import { GraphUp } from "react-bootstrap-icons";
import { SegmentType } from "../../shared/types";
import { GameFrameTimeWidget } from "./game-frame-time.widget";
import { Segment, SegmentCategory, SegmentRenderer } from "./segment";

export class GameFrameTimeSegment extends Segment {
  public readonly id = SegmentType.GameFrameTime;
  public readonly category: SegmentCategory = "widgets";
  public readonly name = "Frame Time";
  public readonly icon = GraphUp;
  public readonly renderers: SegmentRenderer[] = [
    { id: "default", name: "Default", component: GameFrameTimeWidget },
  ];
  public readonly cellWidth = 2;
  public readonly cellHeight = 2;
}
