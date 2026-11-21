import * as winston from "winston";
import { Services } from "./services";
import { MusicProvider } from "./music-provider.interface";

interface SpotifyTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
}

interface SpotifyArtist {
  id: string;
  name: string;
  images: Array<{ url: string; height: number; width: number }>;
}

interface SpotifySearchResponse {
  artists: {
    items: SpotifyArtist[];
  };
}

export class SpotifyService implements MusicProvider {
  public readonly id = "spotify";
  public readonly displayName = "Spotify";
  public readonly icon = 'Spotify';

  constructor(
    private readonly services: Services,
    private readonly logger: winston.Logger
  ) {}

  private accessToken: string | null = null;
  private tokenExpiry: number = 0;

  private async getClientCredentials(): Promise<{ clientId: string; clientSecret: string } | null> {
    const settings = this.services.settings.getSettings();
    if (!settings.spotifyClientId || !settings.spotifyClientSecret) {
      return null;
    }
    return {
      clientId: settings.spotifyClientId,
      clientSecret: settings.spotifyClientSecret,
    };
  }

  private async getAccessToken(): Promise<string | null> {
    const now = Date.now();
    if (this.accessToken && now < this.tokenExpiry - 60_000) {
      return this.accessToken;
    }

    const credentials = await this.getClientCredentials();
    if (!credentials) {
      return null;
    }

    try {
      const response = await fetch("https://accounts.spotify.com/api/token", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Authorization: `Basic ${Buffer.from(
            `${credentials.clientId}:${credentials.clientSecret}`
          ).toString("base64")}`,
        },
        body: new URLSearchParams({ grant_type: "client_credentials" }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        this.logger.warn(`Failed to get Spotify access token: ${response.status} ${errorText}`);
        return null;
      }

      const data: SpotifyTokenResponse = await response.json();
      this.accessToken = data.access_token;
      this.tokenExpiry = now + data.expires_in * 1000;
      return this.accessToken;
    } catch (error) {
      this.logger.warn(`Error getting Spotify access token: ${error}`);
      return null;
    }
  }

  public async getArtistImage(artistName: string): Promise<string | null> {
    const token = await this.getAccessToken();
    if (!token) {
      return null;
    }

    try {
      const searchParams = new URLSearchParams({
        q: artistName,
        type: "artist",
        limit: "1",
      });

      const response = await fetch(
        `https://api.spotify.com/v1/search?${searchParams}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!response.ok) {
        if (response.status === 401) {
          this.accessToken = null;
          return this.getArtistImage(artistName);
        }
        return null;
      }

      const data: SpotifySearchResponse = await response.json();
      if (!data.artists?.items?.length) {
        return null;
      }

      const artist = data.artists.items[0];
      if (!artist.images?.length) {
        return null;
      }

      const largestImage = artist.images.reduce((max, img) =>
        img.width > max.width ? img : max
      );

      return largestImage.url;
    } catch {
      return null;
    }
  }

  public isConfigured(): boolean {
    const settings = this.services.settings.getSettings();
    return Boolean(settings.spotifyClientId && settings.spotifyClientSecret);
  }

  public isPlayer(playerName: string | undefined): boolean {
    if (!playerName) return false;
    const p = playerName.toLowerCase();
    return p === "spotify" || p.startsWith("spotify.") || p.includes("spotify");
  }
}
