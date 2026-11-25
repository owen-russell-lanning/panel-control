export { GameArtworkProvider, GameArtworkUrls } from "../game-artwork-providers";
export { SteamLocalProvider } from "./steam-local.provider";
export { SteamCdnProvider } from "./steam-cdn.provider";
export { RawgProvider } from "./rawg.provider";

import { SteamLocalProvider } from "./steam-local.provider";
import { SteamCdnProvider } from "./steam-cdn.provider";
import { RawgProvider } from "./rawg.provider";
import { GameArtworkProvider } from "../game-artwork-providers";

export const DEFAULT_PROVIDERS: GameArtworkProvider[] = [
  new SteamLocalProvider(),
  new SteamCdnProvider(),
  new RawgProvider(),
];