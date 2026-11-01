import { BrowserWindow } from "electron";
import * as winston from "winston";
import { MusicTrack } from "../types";
import { OsService } from "./os.service";

export class MusicService {
  private currentTrack: MusicTrack | null = null;

  constructor(
    private readonly osService: OsService,
    public readonly logger: winston.Logger
  ) {}

  public getCurrentTrack(): MusicTrack | null {
    this.currentTrack = this.osService.getCurrentMusicTrack();
    return this.currentTrack;
  }

  public broadcast(): void {
    const track = this.getCurrentTrack();
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed()) {
        window.webContents.send("music:current", track);
      }
    }
  }

  public sendCommand(command: "playPause" | "next" | "previous"): void {
    this.osService.sendMusicCommand(command);
    this.broadcast();
    setTimeout(() => {
      this.broadcast();
    }, 150);
  }
}
