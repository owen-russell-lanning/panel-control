import { TelephoneFill } from "react-bootstrap-icons";
import { SegmentType } from "../../shared/types";
import { DiscordCurrentCallWidget } from "./discord-current-call.widget";
import { Segment, SegmentCategory, SegmentRenderer } from "./segment";

export class DiscordCurrentCallSegment extends Segment {
  public readonly id = SegmentType.DiscordCurrentCall;
  public readonly category: SegmentCategory = "widgets";
  public readonly name = "Discord Current Call";
  public readonly icon = TelephoneFill;
  public readonly renderers: SegmentRenderer[] = [
    { id: "default", name: "Default", component: DiscordCurrentCallWidget },
  ];
  public readonly cellWidth = 2;
  public readonly cellHeight = 1;
}
