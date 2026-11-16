import { Speedometer2 } from "react-bootstrap-icons";
import { SegmentType } from "../../shared/types";
import { GameSummaryWidget } from "./game-summary.widget";
import { Segment, SegmentCategory, SegmentRenderer } from "./segment";

export class GameSummarySegment extends Segment {
  public readonly id = SegmentType.GameSummary;
  public readonly category: SegmentCategory = "widgets";
  public readonly name = "Game Summary";
  public readonly icon = Speedometer2;
  public readonly renderers: SegmentRenderer[] = [
    { id: "default", name: "Default", component: GameSummaryWidget },
  ];
  public readonly cellWidth = 2;
  public readonly cellHeight = 1;
}
