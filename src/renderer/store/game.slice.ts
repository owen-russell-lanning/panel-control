import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import { CurrentGame } from "../../shared/types";
import { getGameIdentifier } from "../../shared/utils/game-identifier.util";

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
      const currentAppId = getGameIdentifier(state.currentGame);
      const nextAppId = getGameIdentifier(action.payload);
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
        return;
      }

      const currentAppId = getGameIdentifier(state.currentGame);
      console.log(currentAppId);
      console.log(action.payload.appId);
      if (currentAppId === action.payload.appId) {
        state.currentGameBackgroundArtwork = action.payload.artwork;
      }
    },
  },
});

export const { setCurrentGame, setCurrentGameBackgroundArtwork } =
  gameSlice.actions;
export const gameReducer = gameSlice.reducer;
