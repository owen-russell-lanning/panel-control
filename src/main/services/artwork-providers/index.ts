export { GameArtworkProvider, GameArtworkUrls } from "../game-artwork-providers";
export { SteamCdnProvider } from "./steam-cdn.provider";
export { RawgProvider } from "./rawg.provider";
import { RawgProvider } from "./rawg.provider";
import { GameArtworkProvider } from "../game-artwork-providers";
import { SteamCdnProvider } from "./steam-cdn.provider";
import { SteamLocalProvider } from "./steam-local.provider";

export const DEFAULT_PROVIDERS: GameArtworkProvider[] = [
  new SteamCdnProvider(),
  new RawgProvider(),
];