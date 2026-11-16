import { BrowserWindow } from "electron";
import * as winston from "winston";
import { MusicTrack } from "../../shared/types";
import { OsService } from "./os.service";

export class MusicService {
  private currentTrack: MusicTrack | null = null;

  constructor(
    private readonly osService: OsService,
    public readonly logger: winston.Logger
  ) {}

  public async getCurrentTrack(): Promise<MusicTrack | null> {
    this.currentTrack = await this.osService.getCurrentMusicTrack();
    return this.currentTrack;
  }

  public async broadcast(): Promise<void> {
    const track = await this.getCurrentTrack();
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed()) {
        window.webContents.send("music:current", track);
      }
    }
  }

  public async sendCommand(
    command: "playPause" | "next" | "previous",
    player?: string
  ): Promise<void> {
    try {
      await this.osService.sendMusicCommand(command, player);
    } catch (error: unknown) {
      this.logger.warn(`Failed to send music command "${command}": ${error}`);
    }
    await this.broadcast();
    setTimeout(() => {
      void this.broadcast().catch((error: unknown) => {
        this.logger.warn(`Failed to refresh music state: ${error}`);
      });
    }, 150);
  }
}
