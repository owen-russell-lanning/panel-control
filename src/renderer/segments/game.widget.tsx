import React, { useEffect, useState } from "react";
import { Controller } from "react-bootstrap-icons";
import { CurrentGame } from "../../shared/types";

export function GameWidget(): React.JSX.Element {
  const [game, setGame] = useState<CurrentGame | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [failedIconAppId, setFailedIconAppId] = useState<string | null>(null);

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
    (isLoading ? "Checking..." : "No game detected");
  const gameIcon = game?.steamGame?.iconDataUrl;
  const gameAppId = game?.steamGame?.appId;
  const showGameIcon = Boolean(gameIcon && gameAppId !== failedIconAppId);

  return (
    <div className="game-widget">
      {game?.steamGame && showGameIcon ? (
        <img
          className="game-widget-icon"
          src={gameIcon}
          alt=""
          aria-hidden="true"
          onError={() => setFailedIconAppId(gameAppId ?? null)}
        />
      ) : (
        <Controller className="game-widget-icon-fallback" aria-hidden="true" />
      )}
      <div className="game-widget-details">
        <span className="game-widget-label">Current Game</span>
        <span className="game-widget-name" title={gameName}>{gameName}</span>
      </div>
    </div>
  );
}
