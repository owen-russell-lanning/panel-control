import React, { useState, useEffect } from "react";
import { ChevronRight, Controller } from "react-bootstrap-icons";
import { showLayout, showLayoutWithMusicArtwork, setCurrentTrack } from "../store";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import {
  useLayoutSegment,
  useLayoutSegmentEditing,
} from "./layout-segment.context";

export function GoToLayoutCurrentGameRenderer(): React.JSX.Element {
  const dispatch = useAppDispatch();
  const segment = useLayoutSegment();
  const isEditing = useLayoutSegmentEditing();
  const game = useAppSelector((state) => state.game.currentGame);
  const layout = useAppSelector((state) =>
    state.layouts.layouts.find((candidate) => candidate.id === segment?.layoutId)
  );
  const track = useAppSelector((state) => state.music.currentTrack);
  const artworkUrl = game?.steamGame?.iconDataUrl;
  const [failedArtworkUrl, setFailedArtworkUrl] = useState<string | null>(null);
  const hasArtwork = Boolean(artworkUrl && artworkUrl !== failedArtworkUrl);
  const gameName = game?.steamGame?.name ?? game?.app.processName ?? "No game detected";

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

  return (
    <button
      type="button"
      className="layout-now-playing-button"
      aria-label={`Go to ${layout?.name ?? "linked layout"}`}
      disabled={!layout && !isEditing}
      onClick={() => {
        if (isEditing || !segment || !layout) {
          return;
        }
        if (track?.playbackStatus === "Playing" && track.artUrl) {
          const sourceImage = document.querySelector<HTMLImageElement>(
            ".now-playing-controls-artwork-background [data-music-artwork-target]"
          );
          const rect = sourceImage?.getBoundingClientRect();
          if (
            sourceImage &&
            rect &&
            rect.width > 0 &&
            rect.height > 0 &&
            sourceImage.dataset.musicArtworkTarget === track.artUrl
          ) {
            const artworkContainer = sourceImage.closest<HTMLElement>(
              ".now-playing-controls-artwork-background"
            );
            const containerRect = artworkContainer?.getBoundingClientRect();
            dispatch(
              showLayoutWithMusicArtwork({
                layoutId: layout.id,
                artworkUrl: track.artUrl,
                source: {
                  left: containerRect?.left ?? rect.left,
                  top: containerRect?.top ?? rect.top,
                  width: containerRect?.width ?? rect.width,
                  height: containerRect?.height ?? rect.height,
                  borderRadius: window.getComputedStyle(
                    artworkContainer ?? sourceImage
                  ).borderRadius,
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
