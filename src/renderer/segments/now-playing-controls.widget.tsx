import React, { useLayoutEffect, useRef, useState, useEffect } from "react";
import {
  MusicNoteBeamed,
  PauseFill,
  PlayFill,
  SkipEndFill,
  SkipStartFill,
} from "react-bootstrap-icons";
import { togglePlaybackStatusOptimistic, setCurrentTrack } from "../store";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { PlaybackStatus, MusicCommand } from "../../shared/types";

const formatTime = (seconds: number): string => {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.floor(seconds % 60);
  return `${minutes}:${remainingSeconds.toString().padStart(2, "0")}`;
};

function NowPlayingControls({
  artworkBackground = false,
}: {
  artworkBackground?: boolean;
}): React.JSX.Element {
  const dispatch = useAppDispatch();
  const track = useAppSelector((state) => state.music.currentTrack);
  const [failedArtworkUrl, setFailedArtworkUrl] = useState<string | null>(null);
  const [isTitleOverflowing, setIsTitleOverflowing] = useState(false);
  const [touchInputActive, setTouchInputActive] = useState(false);
  const titleMeasurementRef = useRef<HTMLSpanElement>(null);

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

  // Base height mapping: 1.0x scale at 180px, clamped between 0.7x (126px) and 3x (540px)
  useLayoutEffect(() => {
    const widget = document.querySelector(".now-playing-controls-widget") as HTMLDivElement;
    if (!widget) return;

    // Calculate height factor based on container height
    const containerHeight = widget.getBoundingClientRect().height;
    let factor = containerHeight / 180;
    factor = Math.max(0.7, Math.min(3, factor)); // Clamp between 0.7x and 3x

    widget.style.setProperty("--widget-height-factor", factor.toFixed(2));
  }, []);
  const isPlaying = track?.playbackStatus === PlaybackStatus.Playing;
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
    command: MusicCommand
  ) => {
    event.stopPropagation();
    if (command === MusicCommand.PlayPause) {
      dispatch(togglePlaybackStatusOptimistic());
    }
    void window.panel?.music.sendCommand(command, track?.player);
  };

  const player = track?.player && (
    <span className="now-playing-controls-player" title={track.player}>
      {track.player}
    </span>
  );
  const progress = hasTrackProgress &&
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
    );
  const buttons = (
    <div className="now-playing-controls-buttons">
      <button
        type="button"
        className="now-playing-controls-button"
        aria-label="Previous Track"
        title="Previous Track"
        onClick={(event) => handleCommand(event, MusicCommand.Previous)}
      >
        <SkipStartFill />
      </button>
      <button
        type="button"
        className="now-playing-controls-button now-playing-controls-play-pause"
        aria-label={isPlaying ? "Pause" : "Play"}
        title={isPlaying ? "Pause" : "Play"}
        onClick={(event) => handleCommand(event, MusicCommand.PlayPause)}
      >
        {isPlaying ? <PauseFill /> : <PlayFill />}
      </button>
      <button
        type="button"
        className="now-playing-controls-button"
        aria-label="Next Track"
        title="Next Track"
        onClick={(event) => handleCommand(event, MusicCommand.Next)}
      >
        <SkipEndFill />
      </button>
    </div>
  );

  return (
    <div
      className={`now-playing-controls-widget ${
        [
          touchInputActive ? "music-controls-touch" : "",
          artworkBackground ? "now-playing-controls-artwork-background" : "",
        ]
          .filter(Boolean)
          .join(" ")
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
      {artworkBackground && hasArtwork && (
        <img
          className="now-playing-controls-background-art"
          src={track?.artUrl}
          data-music-artwork-target={track?.artUrl}
          alt=""
          aria-hidden="true"
          onError={() => setFailedArtworkUrl(track?.artUrl ?? null)}
        />
      )}
      <div
        className={
          artworkBackground ? "now-playing-controls-artwork-overlay" : undefined
        }
      >
      <div className="now-playing-controls-track">
        {!artworkBackground && hasArtwork ? (
          <img
            className="now-playing-controls-art"
            src={track?.artUrl}
            data-music-artwork-target={track?.artUrl}
            alt=""
            aria-hidden="true"
            onError={() => setFailedArtworkUrl(track?.artUrl ?? null)}
          />
        ) : !artworkBackground ? (
          <div className="now-playing-controls-art-placeholder" aria-hidden="true">
            <MusicNoteBeamed />
          </div>
        ) : null}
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
          {!artworkBackground && player}
        </div>
      </div>
      {artworkBackground ? (
        <div className="now-playing-controls-artwork-footer">
          {player}
          {progress}
          {buttons}
        </div>
      ) : (
        <>
          {progress}
          {buttons}
        </>
      )}
      </div>
    </div>
  );
}

export function NowPlayingControlsWidget(): React.JSX.Element {
  return <NowPlayingControls />;
}

export function NowPlayingArtworkControlsWidget(): React.JSX.Element {
  return <NowPlayingControls artworkBackground />;
}
