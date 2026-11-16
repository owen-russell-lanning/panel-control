import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import { CurrentGame } from "../../shared/types";

interface GameState {
  currentGame: CurrentGame | null;
  currentGameBackgroundArtwork: string | undefined;
}

const initialState: GameState = {
  currentGame: null,
  currentGameBackgroundArtwork: undefined,
};

export const gameSlice = createSlice({
  name: "game",
  initialState,
  reducers: {
    setCurrentGame: (state, action: PayloadAction<CurrentGame | null>) => {
      const currentAppId =
        state.currentGame?.steamGame?.appId;
      const nextAppId = action.payload?.steamGame?.appId;
      if (currentAppId !== nextAppId) {
        state.currentGameBackgroundArtwork = undefined;
      }
      state.currentGame = action.payload;
    },
    setCurrentGameBackgroundArtwork: (
      state,
      action: PayloadAction<{ appId: string; artwork: string | undefined } | null>
    ) => {
      if (!action.payload) {
        state.currentGameBackgroundArtwork = undefined;
      } else if (
        state.currentGame?.steamGame?.appId === action.payload.appId
      ) {
        state.currentGameBackgroundArtwork = action.payload.artwork;
      }
    },
  },
});

export const { setCurrentGame, setCurrentGameBackgroundArtwork } =
  gameSlice.actions;
export const gameReducer = gameSlice.reducer;
