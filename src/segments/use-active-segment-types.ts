import { useEffect } from "react";
import { GAME_PERFORMANCE_POLL_KEY } from "../constants/poll-intervals";
import { LayoutSegment, SegmentType } from "../types";

const EMPTY_SEGMENTS: LayoutSegment[] = [];

export function useActiveSegmentTypes(
  segments: LayoutSegment[] | undefined,
  needsCurrentGame = false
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
    const layoutLinkRendererIds = new Set(
      segmentList
        .filter((segment) => segment.type === SegmentType.GoToLayout)
        .map((segment) => segment.rendererId)
    );
    if (
      layoutLinkRendererIds.has("current-game") ||
      layoutLinkRendererIds.has("current-status") ||
      needsCurrentGame
    ) {
      types.add(SegmentType.Game);
    }
    if (
      layoutLinkRendererIds.has("now-playing") ||
      layoutLinkRendererIds.has("current-status") ||
      types.has(SegmentType.MusicControl) ||
      types.has(SegmentType.NowPlayingControls)
    ) {
      types.add(SegmentType.Music);
    }
    void window.panel.poll.setActiveSegmentTypes(Array.from(types));
    return () => {
      void window.panel?.poll.setActiveSegmentTypes([]);
    };
  }, [segmentList, needsCurrentGame]);
}
