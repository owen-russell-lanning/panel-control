import React, { useState, useEffect } from "react";
import {
  ChevronRight,
  Controller,
  MusicNoteBeamed,
  QuestionCircle,
} from "react-bootstrap-icons";
import { showLayout, showLayoutWithMusicArtwork, setCurrentTrack } from "../store";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import {
  useLayoutSegment,
  useLayoutSegmentEditing,
} from "./layout-segment.context";

export function GoToLayoutCurrentStatusRenderer(): React.JSX.Element {
  const dispatch = useAppDispatch();
  const segment = useLayoutSegment();
  const isEditing = useLayoutSegmentEditing();
  const game = useAppSelector((state) => state.game.currentGame);
  const track = useAppSelector((state) => state.music.currentTrack);
  const layout = useAppSelector((state) =>
    state.layouts.layouts.find((candidate) => candidate.id === segment?.layoutId)
  );
  const [failedArtworkUrl, setFailedArtworkUrl] = useState<string | null>(null);

  const artworkUrl = game ? game.steamGame?.iconDataUrl : track?.artUrl;
  const hasArtwork = Boolean(artworkUrl && artworkUrl !== failedArtworkUrl);

  useEffect(() => {
    if (!window.panel?.music) {
      return;
    }
    void window.panel.music.getCurrent().then((currentTrack) => {
      dispatch(setCurrentTrack(currentTrack));
    });
    const unsubscribe = window.panel.music.onCurrent((currentTrack) => {
      dispatch(setCurrentTrack(currentTrack));
    });
    return () => {
      unsubscribe();
    };
  }, [dispatch]);

  let title = "No current status";
  let StatusIcon = QuestionCircle;
  if (game) {
    title = game.steamGame?.name ?? game.app.processName;
    StatusIcon = Controller;
  } else if (track) {
    title = track.title;
    StatusIcon = MusicNoteBeamed;
  }

  return (
    <button
      type="button"
      className="layout-now-playing-button"
      aria-label={`Go to ${layout?.name ?? "linked layout"}`}
      disabled={!layout && !isEditing}
      onClick={(event) => {
        if (isEditing || !segment || !layout) {
          return;
        }
        if (!game && track?.playbackStatus === "Playing" && track.artUrl) {
          const sourceImage = event.currentTarget.querySelector<HTMLImageElement>(
            "[data-music-artwork-source]"
          );
          const rect = sourceImage?.getBoundingClientRect();
          if (sourceImage && rect && rect.width > 0 && rect.height > 0) {
            dispatch(
              showLayoutWithMusicArtwork({
                layoutId: layout.id,
                artworkUrl: track.artUrl,
                source: {
                  left: rect.left,
                  top: rect.top,
                  width: rect.width,
                  height: rect.height,
                  borderRadius: window.getComputedStyle(sourceImage).borderRadius,
                },
              })
            );
            return;
          }
        }
        dispatch(showLayout(layout.id));
      }}
    >
      {hasArtwork ? (
        <img
          className="layout-now-playing-art"
          src={artworkUrl}
          data-music-artwork-source={!game && track?.playbackStatus === "Playing" ? "" : undefined}
          alt=""
          aria-hidden="true"
          onError={() => setFailedArtworkUrl(artworkUrl ?? null)}
        />
      ) : (
        <span className="layout-now-playing-art-placeholder" aria-hidden="true">
          <StatusIcon />
        </span>
      )}
      <span className="layout-now-playing-details">
        <span className="layout-now-playing-title" title={title}>
          {title}
        </span>
        <span className="layout-now-playing-layout" title={layout?.name}>
          {layout?.name ?? "Select a layout"}
        </span>
      </span>
      <ChevronRight className="layout-now-playing-arrow" aria-hidden="true" />
    </button>
  );
}
