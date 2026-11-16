import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import { MusicTrack } from "../../shared/types";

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
        state.currentTrack.playbackStatus === "Playing" ? "Paused" : "Playing";
    },
  },
});

export const { setCurrentTrack, togglePlaybackStatusOptimistic } = musicSlice.actions;
export const musicReducer = musicSlice.reducer;
