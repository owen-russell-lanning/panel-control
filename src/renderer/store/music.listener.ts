import { createListenerMiddleware } from "@reduxjs/toolkit";
import { setCurrentTrack, togglePlaybackStatusOptimistic } from "./music.slice";
import { PlaybackStatus } from "../../shared/types";
import type { AppDispatch, RootState } from "./index";

const getTrackKey = (track: { title?: string; artist?: string; player?: string } | null | undefined): string | null => {
  if (!track) return null;
  return `${track.player || "unknown"}|${track.title || ""}|${track.artist || ""}`;
};

export class MusicListener {
  private expectedPlaybackStatus: PlaybackStatus | null = null;
  private expectedTrackKey: string | null = null;
  private readonly listenerMiddleware = createListenerMiddleware();
  private unsubscribe?: () => void;

  get middleware() {
    return this.listenerMiddleware.middleware;
  }

  start(dispatch: AppDispatch, getState: () => RootState): () => void {
    if (!window.panel?.music) {
      return () => {};
    }

    this.listenerMiddleware.startListening({
      actionCreator: togglePlaybackStatusOptimistic,
      effect: (_action, listenerApi) => {
        const state = listenerApi.getState() as RootState;
        const currentTrack = state.music.currentTrack;
        const currentStatus = currentTrack?.playbackStatus;
        this.expectedPlaybackStatus = currentStatus === PlaybackStatus.Playing
          ? PlaybackStatus.Paused
          : PlaybackStatus.Playing;
        this.expectedTrackKey = getTrackKey(currentTrack);
      },
    });

    this.unsubscribe = window.panel.music.onCurrent((currentTrack) => {
      const currentKey = getTrackKey(currentTrack);

      if (this.expectedPlaybackStatus !== null) {
        const state = getState();
        const stateKey = getTrackKey(state.music.currentTrack);

        if (currentKey === stateKey && currentTrack?.playbackStatus !== this.expectedPlaybackStatus) {
          return;
        }

        if (currentKey === this.expectedTrackKey && currentTrack?.playbackStatus === this.expectedPlaybackStatus) {
          this.expectedPlaybackStatus = null;
          this.expectedTrackKey = null;
        }
      }

      dispatch(setCurrentTrack(currentTrack));
    });

    return () => {
      this.unsubscribe?.();
    };
  }
}

export const musicListener = new MusicListener();
