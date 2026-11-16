import { Database } from "react-bootstrap-icons";
import { SegmentType } from "../../shared/types";
import { DiskUsageFullBarRenderer } from "./disk-usage-full-bar.renderer";
import { DiskUsageWidget } from "./disk-usage.widget";
import { Segment, SegmentCategory, SegmentRenderer } from "./segment";

export class DiskUsageSegment extends Segment {
  public readonly id = SegmentType.DiskUsage;
  public readonly category: SegmentCategory = "widgets";
  public readonly name = "Disk usage";
  public readonly icon = Database;
  public readonly renderers: SegmentRenderer[] = [
    { id: "bar", name: "Bar", component: DiskUsageWidget },
    { id: "full-bar", name: "Full bar", component: DiskUsageFullBarRenderer },
  ];
  public readonly cellWidth = 2;
  public readonly cellHeight = 1;
}