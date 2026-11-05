import React, { useLayoutEffect, useRef, useState } from "react";
import {
  MusicNoteBeamed,
  PauseFill,
  PlayFill,
  SkipEndFill,
  SkipStartFill,
} from "react-bootstrap-icons";
import { togglePlaybackStatusOptimistic } from "../store";
import { useAppDispatch, useAppSelector } from "../store/hooks";

const formatTime = (seconds: number): string => {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.floor(seconds % 60);
  return `${minutes}:${remainingSeconds.toString().padStart(2, "0")}`;
};

export function NowPlayingControlsWidget(): React.JSX.Element {
  const dispatch = useAppDispatch();
  const track = useAppSelector((state) => state.music.currentTrack);
  const [failedArtworkUrl, setFailedArtworkUrl] = useState<string | null>(null);
  const [isTitleOverflowing, setIsTitleOverflowing] = useState(false);
  const [touchInputActive, setTouchInputActive] = useState(false);
  const titleMeasurementRef = useRef<HTMLSpanElement>(null);
  const isPlaying = track?.playbackStatus === "Playing";
  const hasArtwork = Boolean(
    track?.artUrl && track.artUrl !== failedArtworkUrl
  );
  const trackPosition = track?.positionSeconds;
  const trackLength = track?.lengthSeconds;
  const hasTrackProgress =
    typeof trackPosition === "number" &&
    typeof trackLength === "number" &&
    trackLength > 0;
  const progressPercent = hasTrackProgress
    ? Math.max(
        0,
        Math.min(100, ((trackPosition ?? 0) / (trackLength ?? 1)) * 100)
      )
    : 0;

  useLayoutEffect(() => {
    const titleMeasurement = titleMeasurementRef.current;
    if (!titleMeasurement) {
      return;
    }

    const updateOverflow = () => {
      const lineHeight = Number.parseFloat(
        window.getComputedStyle(titleMeasurement).lineHeight
      );
      setIsTitleOverflowing(
        Number.isFinite(lineHeight) &&
          titleMeasurement.scrollHeight > lineHeight * 2 + 1
      );
    };
    const observer = new ResizeObserver(updateOverflow);
    observer.observe(titleMeasurement.parentElement ?? titleMeasurement);
    updateOverflow();
    return () => observer.disconnect();
  }, [track?.title]);

  const handleCommand = (
    event: React.MouseEvent,
    command: "previous" | "playPause" | "next"
  ) => {
    event.stopPropagation();
    if (command === "playPause") {
      dispatch(togglePlaybackStatusOptimistic());
    }
    void window.panel?.music.sendCommand(command);
  };

  return (
    <div
      className={`now-playing-controls-widget ${
        touchInputActive ? "music-controls-touch" : ""
      }`}
      onPointerDown={(event) =>
        setTouchInputActive(event.pointerType === "touch")
      }
      onPointerMove={(event) => {
        if (event.pointerType === "mouse" && touchInputActive) {
          setTouchInputActive(false);
        }
      }}
    >
      <div className="now-playing-controls-track">
        {hasArtwork ? (
          <img
            className="now-playing-controls-art"
            src={track?.artUrl}
            alt=""
            aria-hidden="true"
            onError={() => setFailedArtworkUrl(track?.artUrl ?? null)}
          />
        ) : (
          <div className="now-playing-controls-art-placeholder" aria-hidden="true">
            <MusicNoteBeamed />
          </div>
        )}
        <div className="now-playing-controls-details">
          <span
            className={`now-playing-controls-title ${
              isTitleOverflowing ? "now-playing-controls-title-overflowing" : ""
            }`}
            title={track?.title}
          >
            {track?.title ?? "No music playing"}
          </span>
          <span
            ref={titleMeasurementRef}
            className="now-playing-controls-title now-playing-controls-title-measurement"
            aria-hidden="true"
          >
            {track?.title ?? "No music playing"}
          </span>
          {track && (
            <span className="now-playing-controls-artist" title={track.artist}>
              {track.artist}
            </span>
          )}
          {track?.album && (
            <span className="now-playing-controls-album" title={track.album}>
              {track.album}
            </span>
          )}
          {track?.player && (
            <span className="now-playing-controls-player" title={track.player}>
              {track.player}
            </span>
          )}
        </div>
      </div>
      {hasTrackProgress &&
        trackPosition !== undefined &&
        trackLength !== undefined && (
          <div className="now-playing-controls-progress">
            <div className="now-playing-controls-progress-track">
              <div
                className="now-playing-controls-progress-value"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <div className="now-playing-controls-progress-times">
              <span>{formatTime(trackPosition)}</span>
              <span>{formatTime(trackLength)}</span>
            </div>
          </div>
        )}
      <div className="now-playing-controls-buttons">
        <button
          type="button"
          className="now-playing-controls-button"
          aria-label="Previous Track"
          title="Previous Track"
          onClick={(event) => handleCommand(event, "previous")}
        >
          <SkipStartFill />
        </button>
        <button
          type="button"
          className="now-playing-controls-button now-playing-controls-play-pause"
          aria-label={isPlaying ? "Pause" : "Play"}
          title={isPlaying ? "Pause" : "Play"}
          onClick={(event) => handleCommand(event, "playPause")}
        >
          {isPlaying ? <PauseFill /> : <PlayFill />}
        </button>
        <button
          type="button"
          className="now-playing-controls-button"
          aria-label="Next Track"
          title="Next Track"
          onClick={(event) => handleCommand(event, "next")}
        >
          <SkipEndFill />
        </button>
      </div>
    </div>
  );
}
