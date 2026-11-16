import { MusicPlayer } from "react-bootstrap-icons";
import { SegmentType } from "../../shared/types";
import {
  NowPlayingArtworkControlsWidget,
  NowPlayingControlsWidget,
} from "./now-playing-controls.widget";
import { Segment, SegmentCategory, SegmentRenderer } from "./segment";

export class NowPlayingControlsSegment extends Segment {
  public readonly id = SegmentType.NowPlayingControls;
  public readonly category: SegmentCategory = "actions";
  public readonly name = "Now Playing Controls";
  public readonly icon = MusicPlayer;
  public readonly renderers: SegmentRenderer[] = [
    { id: "default", name: "Default", component: NowPlayingControlsWidget },
    {
      id: "artwork-background",
      name: "Artwork Background",
      component: NowPlayingArtworkControlsWidget,
    },
  ];
  public readonly cellWidth = 2;
  public readonly cellHeight = 4;
  /** Resizable segment - min is current size, max is double */
  public readonly minCellWidth = 2;
  public readonly minCellHeight = 4;
  public readonly maxCellWidth = 4;
  public readonly maxCellHeight = 8;
}
