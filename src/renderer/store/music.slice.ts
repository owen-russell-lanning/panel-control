import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import { MusicTrack, PlaybackStatus } from "../../shared/types";

interface MusicState {
  currentTrack: MusicTrack | null;
}

const initialState: MusicState = {
  currentTrack: null,
};

export const musicSlice = createSlice({
  name: "music",
  initialState,
  reducers: {
    setCurrentTrack: (state, action: PayloadAction<MusicTrack | null>) => {
      state.currentTrack = action.payload;
    },
    togglePlaybackStatusOptimistic: (state) => {
      if (!state.currentTrack) {
        return;
      }
      state.currentTrack.playbackStatus =
        state.currentTrack.playbackStatus === PlaybackStatus.Playing
          ? PlaybackStatus.Paused
          : PlaybackStatus.Playing;
    },
  },
});

export const { setCurrentTrack, togglePlaybackStatusOptimistic } = musicSlice.actions;
export const musicReducer = musicSlice.reducer;
