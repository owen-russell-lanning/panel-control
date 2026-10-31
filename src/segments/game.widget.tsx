import React, { useEffect, useState } from "react";
import { CurrentGame } from "../types";

export function GameWidget(): React.JSX.Element {
  const [game, setGame] = useState<CurrentGame | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!window.panel) {
      setIsLoading(false);
      return;
    }

    let active = true;
    const unsubscribe = window.panel.game.onCurrent((currentGame) => {
      setGame(currentGame);
      setIsLoading(false);
    });

    void window.panel.game.getCurrent().then(
      (currentGame) => {
        if (active) {
          setGame(currentGame);
          setIsLoading(false);
        }
      },
      (error: unknown) => {
        console.error("Failed to get current game:", error);
        if (active) {
          setIsLoading(false);
        }
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const gameName = game?.steamGame?.name ??
    (isLoading ? "Checking..." : "Nothing is running");

  return (
    <div className="game-widget">
      <span className="game-widget-name" title={gameName}>
        {gameName}
      </span>
    </div>
  );
}
