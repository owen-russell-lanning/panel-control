import { CurrentGame } from "../types/fullscreen-app";

export function getGameIdentifier(game: CurrentGame | null): string | null {
  if (!game) return null;
  if (game.steamGame?.appId) {
    return game.steamGame.appId;
  }
  if (game.app.steamAppId) {
    return game.app.steamAppId;
  }
  if (game.app.nickname) {
    return `non-steam:${game.app.nickname}`;
  }
  if (game.app.processName) {
    return `non-steam:${game.app.processName}`;
  }
  if (game.app.windowTitle) {
    return `non-steam:${game.app.windowTitle}`;
  }
  return null;
}