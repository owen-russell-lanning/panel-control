import React, { useState } from "react";
import { ChevronRight, MusicNoteBeamed } from "react-bootstrap-icons";
import { showLayout } from "../store";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import {
  useLayoutSegment,
  useLayoutSegmentEditAction,
} from "./layout-segment.context";

export function GoToLayoutNowPlayingRenderer(): React.JSX.Element {
  const dispatch = useAppDispatch();
  const segment = useLayoutSegment();
  const editAction = useLayoutSegmentEditAction();
  const track = useAppSelector((state) => state.music.currentTrack);
  const layout = useAppSelector((state) =>
    state.layouts.layouts.find((candidate) => candidate.id === segment?.layoutId)
  );
  const artworkUrl = track?.artUrl;
  const [failedArtworkUrl, setFailedArtworkUrl] = useState<string | null>(null);
  const hasArtwork = Boolean(artworkUrl && artworkUrl !== failedArtworkUrl);

  return (
    <button
      type="button"
      className="layout-now-playing-button"
      aria-label={`Go to ${layout?.name ?? "linked layout"}`}
      disabled={!layout && !editAction}
      onClick={() => {
        if (!segment) {
          return;
        }
        if (editAction) {
          editAction(segment);
          return;
        }
        if (!layout) {
          return;
        }
        dispatch(showLayout(layout.id));
      }}
    >
      {hasArtwork ? (
        <img
          className="layout-now-playing-art"
          src={artworkUrl}
          alt=""
          aria-hidden="true"
          onError={() => setFailedArtworkUrl(artworkUrl ?? null)}
        />
      ) : (
        <span className="layout-now-playing-art-placeholder" aria-hidden="true">
          <MusicNoteBeamed />
        </span>
      )}
      <span className="layout-now-playing-details">
        <span className="layout-now-playing-title" title={track?.title}>
          {track?.title ?? "No music playing"}
        </span>
        <span className="layout-now-playing-layout" title={layout?.name}>
          {layout?.name ?? "Select a layout"}
        </span>
      </span>
      <ChevronRight className="layout-now-playing-arrow" aria-hidden="true" />
    </button>
  );
}
