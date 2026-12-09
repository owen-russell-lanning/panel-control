import { BrowserWindow, screen } from "electron";
import * as winston from "winston";
import { DisplayInfo } from "../../shared/types";
import { SettingsService } from "./settings.service";

export class DisplayService {
  constructor(
    private readonly settingsService: SettingsService,
    public readonly logger: winston.Logger
  ) {}

  public async init(): Promise<void> {
  
    const isDebug = this.settingsService.getSettings().isDebug
    if(isDebug){
      this.logger.info("Displays found: " + JSON.stringify(this.getDisplays().map(d => d.id)));
    }

    const currentId = this.settingsService.getSettings().displayId;
    const currentBounds = this.settingsService.getSettings().displayBounds;
    if (currentId === undefined) {
      this.logger.info("No displayId configured");
      return;
    }
    else if(isDebug){
      this.logger.info("Using display with Id " + currentId)
    }

    this.switchToDisplay(currentId, undefined, currentBounds);
  }

  public switchToDisplay(displayId: number, window?: BrowserWindow, displayBounds?: { x: number; y: number; width: number; height: number }): void {
    let targetDisplay = screen
      .getAllDisplays()
      .find((d) => d.id === displayId);

    if (!targetDisplay && displayBounds) {
      // Display IDs can change after a reboot, but a monitor's position on the
      // desktop is stable. Fall back to matching by bounds so the app reopens
      // on the correct monitor even when the numeric ID has been reassigned.
      targetDisplay = screen
        .getAllDisplays()
        .find(
          (d) =>
            d.bounds.x === displayBounds.x &&
            d.bounds.y === displayBounds.y &&
            d.bounds.width === displayBounds.width &&
            d.bounds.height === displayBounds.height
        );
    }

    if (!targetDisplay) {
      this.logger.warn(`Display with id ${displayId} not found`);
      return;
    }

    const win = window ?? BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
    if (!win) {
      this.logger.warn("No browser window available to move");
      return;
    }

    const { x, y, width, height } = targetDisplay.bounds;
    const edgeOverlap = process.platform === "linux" ? 1 : 0;
    win.setBounds({
      x,
      y,
      width: width + edgeOverlap,
      height: height + edgeOverlap,
    });
    this.logger.info(`Switched window to display ${displayId} at (${x}, ${y}, ${width}x${height})`);
  }

  public getDisplays(): DisplayInfo[] {
    const primaryId = screen.getPrimaryDisplay().id;

    return screen.getAllDisplays().map((display, index) => ({
      id: display.id,
      label: display.label || `Display ${index + 1}`,
      isPrimary: display.id === primaryId,
      bounds: display.bounds,
      resolution: {
        width: display.size.width,
        height: display.size.height,
      },
    }));
  }

  public getDisplay(id: number): DisplayInfo | undefined {
    return this.getDisplays().find(d => d.id === id);
  }
}
