export interface GameArtworkUrls {
  icon?: string;
  hero?: string;
  logo?: string;
  grid?: string;
}

export interface GameArtworkProvider {
  name: string;
  canProvide(gameName: string, steamAppId?: string, rawgApiKey?: string): boolean;
  getArtwork(gameName: string, steamAppId?: string, rawgApiKey?: string): Promise<GameArtworkUrls>;
}