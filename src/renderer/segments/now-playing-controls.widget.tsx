import React, { useLayoutEffect, useRef, useState, useEffect, useCallback } from "react";
import {
  Spotify,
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

const ICON_MAP: Record<string, React.ComponentType<any>> = {
  Spotify,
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
  const [providerArtistImage, setProviderArtistImage] = useState<string | null>(null);
  const [providerArtistImageLoading, setProviderArtistImageLoading] = useState(false);
  const [activeProviderId, setActiveProviderId] = useState<string | null>(null);
  const [activeProviderIcon, setActiveProviderIcon] = useState<React.ComponentType<any> | null>(null);
  const titleMeasurementRef = useRef<HTMLSpanElement>(null);
  const lastFetchedTrackRef = useRef<string | null>(null);
  const widgetRef = useRef<HTMLDivElement>(null);

  const fetchProviderArtistImage = useCallback(async (providerId: string, artistName: string) => {
    if (!window.panel?.musicProviders?.getArtistImage) return;
    setProviderArtistImageLoading(true);
    try {
      const imageUrl = await window.panel.musicProviders.getArtistImage(providerId, artistName);
      setProviderArtistImage(imageUrl);
    } catch {
      setProviderArtistImage(null);
    } finally {
      setProviderArtistImageLoading(false);
    }
  }, []);

  const checkProviderPlayer = useCallback(async (providerId: string, playerName: string | undefined) => {
    if (!window.panel?.musicProviders?.isPlayer) return false;
    return window.panel.musicProviders.isPlayer(providerId, playerName);
  }, []);

  useEffect(() => {
    if (!window.panel?.music) {
      return;
    }
    void window.panel.music.getCurrent().then((currentTrack) => {
      dispatch(setCurrentTrack(currentTrack));
    });
  }, [dispatch]);

  useEffect(() => {
    if (!track?.player || !window.panel?.musicProviders?.isPlayer) return;
    let cancelled = false;
    (async () => {
      const panel = window.panel;
      if (!panel?.musicProviders?.getConfiguredProviders) return;
      const providers = await panel.musicProviders.getConfiguredProviders?.() ?? [];
      for (const provider of providers) {
        if (cancelled) return;
        const isPlayer = await checkProviderPlayer(provider.id, track.player);
        if (isPlayer) {
          setActiveProviderId(provider.id);
          setActiveProviderIcon(ICON_MAP[provider.icon] || null);
          return;
        }
      }
      if (!cancelled) setActiveProviderId(null);
    })();
    return () => { cancelled = true; };
  }, [track?.player, checkProviderPlayer]);

  useEffect(() => {
    const artist = track?.artist;
    const title = track?.title;
    const trackKey = title && artist ? `${title}|${artist}` : null;

    if (activeProviderId && trackKey && trackKey !== lastFetchedTrackRef.current) {
      lastFetchedTrackRef.current = trackKey;
      if (artist) {
        setProviderArtistImage(null);
        fetchProviderArtistImage(activeProviderId, artist);
      }
    } else if (!activeProviderId) {
      lastFetchedTrackRef.current = null;
      setProviderArtistImage(null);
    }
  }, [activeProviderId, track?.title, track?.artist, fetchProviderArtistImage]);

  // Base height mapping: 1.0x scale at 180px, clamped between 0.7x (126px) and 3x (540px)
  useLayoutEffect(() => {
    const widget = widgetRef.current;
    if (!widget) return;

    const updateFactor = () => {
      const containerHeight = widget.getBoundingClientRect().height;
      let factor = containerHeight / 180;
      factor = Math.max(0.7, Math.min(3, factor)); // Clamp between 0.7x and 3x
      widget.style.setProperty("--widget-height-factor", factor.toFixed(2));
    };

    updateFactor();
    window.addEventListener("resize", updateFactor);
    return () => window.removeEventListener("resize", updateFactor);
  }, []);
  const isPlaying = track?.playbackStatus === PlaybackStatus.Playing;
  const hasProviderArtistImage = Boolean(providerArtistImage && !providerArtistImageLoading);
  const artworkUrl = track?.artUrl;
  const hasArtwork = Boolean(artworkUrl && artworkUrl !== failedArtworkUrl);
  const trackPosition = track?.positionSeconds;
  const trackLength = track?.lengthSeconds;
  const [displayedPositionSeconds, setDisplayedPositionSeconds] = useState(
    trackPosition ?? 0
  );

  useEffect(() => {
    const positionAtSync = trackPosition ?? 0;
    setDisplayedPositionSeconds(positionAtSync);

    if (
      !isPlaying ||
      typeof trackPosition !== "number" ||
      typeof trackLength !== "number" ||
      trackLength <= 0
    ) {
      return;
    }

    const syncedAt = performance.now();
    let animationId: number;
    const updatePosition = (now: number) => {
      const position = positionAtSync + (now - syncedAt) / 1000;
      setDisplayedPositionSeconds(Math.min(position, trackLength));

      if (position < trackLength) {
        animationId = requestAnimationFrame(updatePosition);
      }
    };

    animationId = requestAnimationFrame(updatePosition);
    return () => cancelAnimationFrame(animationId);
  }, [
    isPlaying,
    track?.artist,
    track?.player,
    track?.title,
    trackLength,
    trackPosition,
  ]);

  const hasTrackProgress =
    typeof trackPosition === "number" &&
    typeof trackLength === "number" &&
    trackLength > 0;
  const progressPercent = hasTrackProgress
    ? Math.max(
      0,
      Math.min(100, (displayedPositionSeconds / (trackLength ?? 1)) * 100)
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
          <span>{formatTime(displayedPositionSeconds)}</span>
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
      ref={widgetRef}
      className={`now-playing-controls-widget ${[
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
      {artworkBackground && hasArtwork && artworkUrl && (
        <img
          className="now-playing-controls-background-art"
          src={artworkUrl}
          data-music-artwork-target={artworkUrl}
          alt=""
          aria-hidden="true"
          onError={() => setFailedArtworkUrl(artworkUrl)}
        />
      )}
      <div
        className={
          artworkBackground ? "now-playing-controls-artwork-overlay" : undefined
        }
      >
        <div className="now-playing-controls-track">
          {!artworkBackground && hasArtwork && artworkUrl ? (
            <img
              className="now-playing-controls-art"
              src={artworkUrl}
              data-music-artwork-target={artworkUrl}
              alt=""
              aria-hidden="true"
              onError={() => setFailedArtworkUrl(artworkUrl)}
            />
          ) : !artworkBackground ? (
            <div className="now-playing-controls-art-placeholder" aria-hidden="true">
              <MusicNoteBeamed />
            </div>
          ) : null}
          <div className="now-playing-controls-details">
            <div className="player-wrapper w-100 d-flex flex-row align-items-end justify-content-between">
              <div className="d-flex flex-row align-items-center gap-2">
              <span className={`equalizer ${isPlaying ? "playing" : "paused"}`} aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <small>{isPlaying ? "Now Playing" : "Paused"}</small>
              </div>
            <div className="glassy-chip">

              {activeProviderIcon ? React.createElement(activeProviderIcon) : null}

              {player}</div>

          </div>

          {!artworkBackground && player}
        </div>
      </div>
      {artworkBackground ? (
        <div className="now-playing-controls-artwork-footer">
          <span className="now-playing-controls-song-title" title={track?.title}>
            {track?.title ?? "No music playing"}
          </span>

          {providerArtistImageLoading ? (
            <div className="now-playing-controls-artist-row">
              <span className="now-playing-controls-provider-artist loading-spinner" aria-hidden="true" />
              <div>
                <span className="now-playing-controls-artist" title={track?.artist}>
                  {track?.artist}
                </span>
                {track?.album && (
                  <span className="now-playing-controls-album" title={track.album}>
                    {track.album}
                  </span>
                )}
              </div>
            </div>
          ) : hasProviderArtistImage && providerArtistImage ? (
            <div className="now-playing-controls-artist-row">
              <img
                className="now-playing-controls-provider-artist"
                src={providerArtistImage}
                alt=""
                aria-hidden="true"
                onError={() => setFailedArtworkUrl(providerArtistImage)}
              />
              <div>
                <span className="now-playing-controls-artist" title={track?.artist}>
                  {track?.artist}
                </span>
                {track?.album && (
                  <span className="now-playing-controls-album" title={track.album}>
                    {track.album}
                  </span>
                )}
              </div>
            </div>
          ) : null}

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
    </div >
  );
}

export function NowPlayingControlsWidget(): React.JSX.Element {
  return <NowPlayingControls />;
}

export function NowPlayingArtworkControlsWidget(): React.JSX.Element {
  return <NowPlayingControls artworkBackground />;
}
