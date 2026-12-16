import { useEffect } from "react";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { setCurrentGameBackgroundArtwork } from "../store";
import { getGameIdentifier } from "../../shared/utils/game-identifier.util";

export function useGameBackground(): void {
  const dispatch = useAppDispatch();
  const currentGameIdentifier = useAppSelector(
    (state) => getGameIdentifier(state.game.currentGame)
  );

  useEffect(() => {
    if (!window.panel?.game || !currentGameIdentifier) {
      return;
    }
    let active = true;
    void window.panel.game.getBackgroundArtwork(currentGameIdentifier).then(
      (artwork) => {
        if (active) {
          dispatch(
            setCurrentGameBackgroundArtwork({
              appId: currentGameIdentifier,
              artwork,
            })
          );
        }
      },
      (error: unknown) => {
        console.error("Failed to get current game artwork:", error);
      }
    );

    return () => {
      active = false;
    };
  }, [dispatch, currentGameIdentifier]);
}
