import { MicMuteFill } from "react-bootstrap-icons";
import { SegmentType } from "../../shared/types";
import { DiscordMicToggleWidget } from "./discord-mic-toggle.widget";
import { Segment, SegmentCategory, SegmentRenderer } from "./segment";

export class DiscordMicToggleSegment extends Segment {
  public readonly id = SegmentType.DiscordMicToggle;
  public readonly category: SegmentCategory = "actions";
  public readonly name = "Discord Voice";
  public readonly icon = MicMuteFill;
  public readonly renderers: SegmentRenderer[] = [
    { id: "default", name: "Default", component: DiscordMicToggleWidget },
  ];
  public readonly cellWidth = 2;
  public readonly cellHeight = 2;
}
