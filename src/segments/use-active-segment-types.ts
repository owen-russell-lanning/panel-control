import { useEffect } from "react";
import { GAME_PERFORMANCE_POLL_KEY } from "../constants/poll-intervals";
import { LayoutSegment, SegmentType } from "../types";

const EMPTY_SEGMENTS: LayoutSegment[] = [];

export function useActiveSegmentTypes(
  segments: LayoutSegment[] | undefined
): void {
  const segmentList = segments ?? EMPTY_SEGMENTS;
  useEffect(() => {
    if (!window.panel) {
      return;
    }
    const types = new Set<string>(
      segmentList.map((segment) => segment.type)
    );
    if (
      types.has(SegmentType.GameSummary) ||
      types.has(SegmentType.GameFrameTime)
    ) {
      types.add(GAME_PERFORMANCE_POLL_KEY);
    }
    if (
      segmentList.some(
        (segment) =>
          segment.type === SegmentType.GoToLayout &&
          segment.rendererId === "current-game"
      )
    ) {
      types.add(SegmentType.Game);
    }
    if (types.has(SegmentType.MusicControl)) {
      types.add(SegmentType.Music);
    }
    void window.panel.poll.setActiveSegmentTypes(Array.from(types));
    return () => {
      void window.panel?.poll.setActiveSegmentTypes([]);
    };
  }, [segmentList]);
}
