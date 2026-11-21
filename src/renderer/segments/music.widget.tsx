import React, { useState, useEffect, useCallback } from "react";
import { MusicNoteBeamed, PauseFill, PlayFill } from "react-bootstrap-icons";
import { useAppSelector, useAppDispatch } from "../store/hooks";
import { MusicTrack, PlaybackStatus } from "../../shared/types";
import { setCurrentTrack } from "../store";

export function MusicWidget(): React.JSX.Element {
  const dispatch = useAppDispatch();
  const track = useAppSelector((state) => state.music.currentTrack);
  const [hasImageError, setHasImageError] = useState(false);
  const [localTrack, setLocalTrack] = useState<MusicTrack | null>(null);
  const [providerArtistImage, setProviderArtistImage] = useState<string | null>(null);
  const [providerArtistImageLoading, setProviderArtistImageLoading] = useState(false);
  const [activeProviderId, setActiveProviderId] = useState<string | null>(null);
  const lastFetchedTrackRef = React.useRef<string | null>(null);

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

  useEffect(() => {
    if (!track?.player || !window.panel?.musicProviders?.isPlayer) return;
    let cancelled = false;
    (async () => {
      const panel = window.panel;
      if (!panel?.musicProviders?.getConfiguredProviders) return;
      const providers = await panel.musicProviders.getConfiguredProviders?.() ?? [];
      for (const provider of providers) {
        if (cancelled) return;
        if (provider.configured) {
          const isPlayer = await checkProviderPlayer(provider.id, track.player);
          if (isPlayer) {
            setActiveProviderId(provider.id);
            return;
          }
        }
      }
      if (!cancelled) setActiveProviderId(null);
    })();
    return () => { cancelled = true; };
  }, [track?.player, checkProviderPlayer]);

  useEffect(() => {
    const effectiveTrack = localTrack ?? track;
    const artist = effectiveTrack?.artist;
    const title = effectiveTrack?.title;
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
  }, [activeProviderId, localTrack?.title, localTrack?.artist, track?.title, track?.artist, fetchProviderArtistImage]);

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
  const effectiveTrack = localTrack ?? track;
  const hasProviderArtistImage = Boolean(providerArtistImage && !providerArtistImageLoading);
  const artworkUrl = effectiveTrack?.artUrl;
  const showCoverArt = Boolean(artworkUrl && !hasImageError);

  return (
    <div className="music-widget">
      <div className="music-widget-body">
        {showCoverArt && artworkUrl ? (
          <div className="music-widget-art-wrapper">
            <img
              src={artworkUrl}
              alt={effectiveTrack?.album ?? effectiveTrack?.title}
              className="music-widget-art"
              data-music-artwork-target={artworkUrl}
              onError={() => setHasImageError(true)}
            />
            {hasProviderArtistImage && providerArtistImage && (
              <img
                className="music-widget-provider-artist"
                src={providerArtistImage}
                alt=""
                aria-hidden="true"
                onError={() => setHasImageError(true)}
              />
            )}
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
