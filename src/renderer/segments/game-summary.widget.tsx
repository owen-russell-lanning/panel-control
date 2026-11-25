import React from "react";
import { useAppSelector } from "../store/hooks";

export function GameSummaryWidget(): React.JSX.Element {
  const game = useAppSelector((state) => state.game.currentGame);
  const fpsText = game?.fps == null ? "Unavailable" : String(game.fps);

  return (
    <div className="game-summary-widget">
      <span className="game-summary-label">FPS</span>
      <span
        className="game-summary-value"
        title={game?.steamGame?.name ?? game?.app?.nickname ?? game?.app?.processName}
      >
        {fpsText}
      </span>
    </div>
  );
}
