import { Segment, SegmentCategory } from "./segment";
import { CpuUsageSegment } from "./cpu-usage.segment";
import { CpuCoreUsageSegment } from "./cpu-core-usage.segment";
import { DiskUsageSegment } from "./disk-usage.segment";
import { MemoryUsageSegment } from "./memory-usage.segment";

export const SEGMENT_CATEGORIES: { id: SegmentCategory; label: string }[] = [
  { id: "actions", label: "Actions" },
  { id: "widgets", label: "Widgets" },
];

export const SEGMENT_CATALOG: Segment[] = [
  new CpuUsageSegment(),
  new CpuCoreUsageSegment(),
  new DiskUsageSegment(),
  new MemoryUsageSegment(),
];
