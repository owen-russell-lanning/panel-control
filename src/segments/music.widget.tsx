import React, { useState } from "react";
import { MusicNoteBeamed, PauseFill, PlayFill } from "react-bootstrap-icons";
import { useAppSelector } from "../store/hooks";

export function MusicWidget(): React.JSX.Element {
  const track = useAppSelector((state) => state.music.currentTrack);
  const [hasImageError, setHasImageError] = useState(false);

  if (!track) {
    return (
      <div className="music-widget music-widget-empty">
        <MusicNoteBeamed className="music-widget-empty-icon" />
        <span className="music-widget-empty-text">No music playing</span>
      </div>
    );
  }

  const isPlaying = track.playbackStatus === "Playing";
  const showCoverArt = Boolean(track.artUrl && !hasImageError);

  return (
    <div className="music-widget">
      <div className="music-widget-body">
        {showCoverArt ? (
          <img
            src={track.artUrl}
            alt={track.album ?? track.title}
            className="music-widget-art"
            data-music-artwork-target={track.artUrl}
            onError={() => setHasImageError(true)}
          />
        ) : (
          <div className="music-widget-art-placeholder">
            <MusicNoteBeamed className="music-widget-art-placeholder-icon" />
          </div>
        )}
        <div className="music-widget-details">
          <span className="music-widget-title" title={track.title}>
            {track.title}
          </span>
          <span className="music-widget-artist" title={track.artist}>
            {track.artist}
          </span>
          {track.album && (
            <span className="music-widget-album" title={track.album}>
              {track.album}
            </span>
          )}
        </div>
      </div>
      <div className="music-widget-footer">
        {track.player && (
          <span className="music-widget-player" title={track.player}>
            {track.player}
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
