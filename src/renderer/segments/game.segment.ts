import { Controller } from "react-bootstrap-icons";
import { SegmentType } from "../../shared/types";
import { Segment, SegmentCategory, SegmentRenderer } from "./segment";
import { GameWidget } from "./game.widget";

export class GameSegment extends Segment {
  public readonly id = SegmentType.Game;
  public readonly category: SegmentCategory = "widgets";
  public readonly name = "Current Game";
  public readonly icon = Controller;
  public readonly renderers: SegmentRenderer[] = [
    { id: "default", name: "Default", component: GameWidget },
  ];
  public readonly cellWidth = 2;
  public readonly cellHeight = 1;
}
