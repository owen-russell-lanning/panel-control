import { createListenerMiddleware } from "@reduxjs/toolkit";
import { setCurrentTrack, togglePlaybackStatusOptimistic } from "./music.slice";
import { PlaybackStatus } from "../../shared/types";
import type { AppDispatch, RootState } from "./index";

export const musicListenerMiddleware = createListenerMiddleware();

let expectedPlaybackStatus: PlaybackStatus | null = null;
let expectedTrackKey: string | null = null;

const getTrackKey = (track: { title?: string; artist?: string; player?: string } | null | undefined): string | null => {
  if (!track) return null;
  return `${track.player || "unknown"}|${track.title || ""}|${track.artist || ""}`;
};

export const startMusicListener = (dispatch: AppDispatch, getState: () => RootState) => {
  if (!window.panel?.music) return;

  const unsubscribe = window.panel.music.onCurrent((currentTrack) => {
    const currentKey = getTrackKey(currentTrack);
    
    // If we're expecting a specific status for a specific track, filter events
    if (expectedPlaybackStatus !== null) {
      const state = getState();
      const stateKey = getTrackKey(state.music.currentTrack);
      
      // Only filter if it's the same track
      if (currentKey === stateKey && currentTrack?.playbackStatus !== expectedPlaybackStatus) {
        return;
      }
      
      // If this event matches what we expect, clear the expectation
      if (currentKey === expectedTrackKey && currentTrack?.playbackStatus === expectedPlaybackStatus) {
        expectedPlaybackStatus = null;
        expectedTrackKey = null;
      }
    }
    
    dispatch(setCurrentTrack(currentTrack));
  });

  return unsubscribe;
};

musicListenerMiddleware.startListening({
  actionCreator: togglePlaybackStatusOptimistic,
  effect: (_action, listenerApi) => {
    const state = listenerApi.getState() as RootState;
    const currentTrack = state.music.currentTrack;
    const currentStatus = currentTrack?.playbackStatus;
    expectedPlaybackStatus = currentStatus === PlaybackStatus.Playing
      ? PlaybackStatus.Paused
      : PlaybackStatus.Playing;
    expectedTrackKey = getTrackKey(currentTrack);
  },
});