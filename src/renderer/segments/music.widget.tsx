import React, { useState, useEffect } from "react";
import { MusicNoteBeamed, PauseFill, PlayFill } from "react-bootstrap-icons";
import { useAppSelector, useAppDispatch } from "../store/hooks";
import { MusicTrack, PlaybackStatus } from "../../shared/types";
import { setCurrentTrack } from "../store";

export function MusicWidget(): React.JSX.Element {
  const dispatch = useAppDispatch();
  const track = useAppSelector((state) => state.music.currentTrack);
  const [hasImageError, setHasImageError] = useState(false);
  const [localTrack, setLocalTrack] = useState<MusicTrack | null>(null);

  useEffect(() => {
    if (!window.panel?.music) {
      return;
    }
    // Immediate fetch to get current track right away
    void window.panel.music.getCurrent().then((currentTrack) => {
      dispatch(setCurrentTrack(currentTrack));
      setLocalTrack(currentTrack);
    });

    // Subscribe to future updates
    const unsubscribe = window.panel.music.onCurrent((currentTrack) => {
      dispatch(setCurrentTrack(currentTrack));
      setLocalTrack(currentTrack);
    });
    return () => {
      unsubscribe();
    };
  }, [dispatch]);

  if (!localTrack && !track) {
    return (
      <div className="music-widget music-widget-empty">
        <MusicNoteBeamed className="music-widget-empty-icon" />
        <span className="music-widget-empty-text">No music playing</span>
      </div>
    );
  }

  const isPlaying =
    localTrack?.playbackStatus === PlaybackStatus.Playing ||
    track?.playbackStatus === PlaybackStatus.Playing;
  const showCoverArt = Boolean((localTrack?.artUrl ?? track?.artUrl) && !hasImageError);
  const effectiveTrack = localTrack ?? track;

  return (
    <div className="music-widget">
      <div className="music-widget-body">
        {showCoverArt ? (
          <div className="music-widget-art-wrapper">
            <img
              src={effectiveTrack?.artUrl}
              alt={effectiveTrack?.album ?? effectiveTrack?.title}
              className="music-widget-art"
              data-music-artwork-target={effectiveTrack?.artUrl}
              onError={() => setHasImageError(true)}
            />
          </div>
        ) : (
          <div className="music-widget-art-placeholder">
            <MusicNoteBeamed className="music-widget-art-placeholder-icon" />
          </div>
        )}
        <div className="music-widget-details">
          <span className="music-widget-title" title={effectiveTrack?.title}>
            {effectiveTrack?.title}
          </span>
          <span className="music-widget-artist" title={effectiveTrack?.artist}>
            {effectiveTrack?.artist}
          </span>
          {effectiveTrack?.album && (
            <span className="music-widget-album" title={effectiveTrack?.album}>
              {effectiveTrack?.album}
            </span>
          )}
        </div>
      </div>
      <div className="music-widget-footer">
        {effectiveTrack?.player && (
          <span className="music-widget-player" title={effectiveTrack?.player}>
            {effectiveTrack?.player}
          </span>
        )}
        <div className="music-widget-status-badge">
          {isPlaying ? (
            <PlayFill className="music-widget-status-icon playing" />
          ) : (
            <PauseFill className="music-widget-status-icon paused" />
          )}
        </div>
      </div>
    </div>
  );
}
