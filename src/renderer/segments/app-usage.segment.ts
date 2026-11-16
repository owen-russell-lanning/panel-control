import { Activity } from "react-bootstrap-icons";
import { SegmentType } from "../../shared/types";
import { AppUsageWidget } from "./app-usage.widget";
import { Segment, SegmentCategory, SegmentRenderer } from "./segment";

export class AppUsageSegment extends Segment {
  public readonly id = SegmentType.AppUsage;
  public readonly category: SegmentCategory = "widgets";
  public readonly name = "This Application";
  public readonly icon = Activity;
  public readonly renderers: SegmentRenderer[] = [
    { id: "bar", name: "Bar", component: AppUsageWidget },
  ];
  public readonly cellWidth = 2;
  public readonly cellHeight = 1;
}
