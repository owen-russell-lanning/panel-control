import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import { CurrentGame } from "../types";

interface GameState {
  currentGame: CurrentGame | null;
}

const initialState: GameState = {
  currentGame: null,
};

export const gameSlice = createSlice({
  name: "game",
  initialState,
  reducers: {
    setCurrentGame: (state, action: PayloadAction<CurrentGame | null>) => {
      state.currentGame = action.payload;
    },
  },
});

export const { setCurrentGame } = gameSlice.actions;
export const gameReducer = gameSlice.reducer;
