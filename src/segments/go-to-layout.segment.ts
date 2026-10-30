import { BoxArrowRight } from "react-bootstrap-icons";
import { SegmentType } from "../types";
import { GoToLayoutRenderer } from "./go-to-layout.renderer";
import { Segment, SegmentCategory, SegmentRenderer } from "./segment";

export class GoToLayoutSegment extends Segment {
  public readonly id = SegmentType.GoToLayout;
  public readonly category: SegmentCategory = "actions";
  public readonly name = "Go to layout";
  public readonly icon = BoxArrowRight;
  public readonly renderers: SegmentRenderer[] = [
    { id: "button", name: "Button", component: GoToLayoutRenderer },
  ];
  public readonly cellWidth = 2;
  public readonly cellHeight = 1;
}
