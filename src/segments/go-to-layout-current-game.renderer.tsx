import React, { useState } from "react";
import { ChevronRight, Controller } from "react-bootstrap-icons";
import { showLayout } from "../store";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import {
  useLayoutSegment,
  useLayoutSegmentEditAction,
} from "./layout-segment.context";

export function GoToLayoutCurrentGameRenderer(): React.JSX.Element {
  const dispatch = useAppDispatch();
  const segment = useLayoutSegment();
  const editAction = useLayoutSegmentEditAction();
  const game = useAppSelector((state) => state.game.currentGame);
  const layout = useAppSelector((state) =>
    state.layouts.layouts.find((candidate) => candidate.id === segment?.layoutId)
  );
  const artworkUrl = game?.steamGame?.iconDataUrl;
  const [failedArtworkUrl, setFailedArtworkUrl] = useState<string | null>(null);
  const hasArtwork = Boolean(artworkUrl && artworkUrl !== failedArtworkUrl);
  const gameName = game?.steamGame?.name ?? game?.app.processName ?? "No game detected";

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
          <Controller />
        </span>
      )}
      <span className="layout-now-playing-details">
        <span className="layout-now-playing-title" title={gameName}>
          {gameName}
        </span>
        <span className="layout-now-playing-layout" title={layout?.name}>
          {layout?.name ?? "Select a layout"}
        </span>
      </span>
      <ChevronRight className="layout-now-playing-arrow" aria-hidden="true" />
    </button>
  );
}
