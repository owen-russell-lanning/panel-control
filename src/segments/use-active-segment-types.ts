import { useEffect } from "react";
import { LayoutSegment } from "../types";

const EMPTY_SEGMENTS: LayoutSegment[] = [];

export function useActiveSegmentTypes(
  segments: LayoutSegment[] | undefined
): void {
  const segmentList = segments ?? EMPTY_SEGMENTS;
  useEffect(() => {
    if (!window.panel) {
      return;
    }
    const types = Array.from(new Set(segmentList.map((segment) => segment.type)));
    void window.panel.poll.setActiveSegmentTypes(types);
    return () => {
      void window.panel?.poll.setActiveSegmentTypes([]);
    };
  }, [segmentList]);
}
