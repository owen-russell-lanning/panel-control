import { app, nativeImage } from "electron";
import { randomUUID } from "crypto";
import * as fs from "fs";
import * as path from "path";
import sharp from "sharp";
import * as winston from "winston";

const IMAGE_EXTENSIONS = new Set([
  ".avif",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".bmp",
  ".gif",
]);

const MAX_IMAGE_WIDTH = 2560;
const MAX_IMAGE_HEIGHT = 1440;
const AVIF_QUALITY = 90;
const AVIF_EFFORT = 2;

export class ThemeBackgroundService {
  private imagePath: string;
  private revision = 0;

  constructor(private readonly logger: winston.Logger) {
    const userDataPath = app.getPath("userData");
    this.imagePath = this.findSavedImagePaths(userDataPath)[0] ??
      path.join(userDataPath, "theme-background.avif");
  }

  public async saveImage(filePath: string): Promise<string> {
    const extension = path.extname(filePath).toLowerCase();
    if (!IMAGE_EXTENSIONS.has(extension)) {
      throw new Error(`Unsupported theme background image format: ${extension}`);
    }

    const userDataPath = app.getPath("userData");
    const destinationPath = path.join(
      userDataPath,
      `theme-background-${Date.now()}-${randomUUID()}.avif`
    );
    const temporaryPath = path.join(
      userDataPath,
      `.theme-background-${randomUUID()}.avif`
    );
    fs.mkdirSync(userDataPath, { recursive: true });
    const input =
      extension === ".bmp"
        ? this.loadBitmap(filePath)
        : filePath;

    try {
      await sharp(input)
        .resize({
          width: MAX_IMAGE_WIDTH,
          height: MAX_IMAGE_HEIGHT,
          fit: "inside",
          withoutEnlargement: true,
        })
        .avif({ quality: AVIF_QUALITY, effort: AVIF_EFFORT })
        .toFile(temporaryPath);
      fs.renameSync(temporaryPath, destinationPath);
    } catch (error) {
      if (fs.existsSync(temporaryPath)) {
        fs.unlinkSync(temporaryPath);
      }
      throw error;
    }

    const previousPath = this.imagePath;
    this.imagePath = destinationPath;
    this.revision += 1;
    if (previousPath !== destinationPath && fs.existsSync(previousPath)) {
      try {
        fs.unlinkSync(previousPath);
      } catch (error) {
        this.logger.warn(
          `Unable to remove previous theme background ${previousPath}: ${error}`
        );
      }
    }
    this.logger.info(`Theme background saved to ${this.imagePath}`);
    return this.createImageUrl();
  }

  public async getImageUrl(): Promise<string | null> {
    if (!fs.existsSync(this.imagePath)) {
      return null;
    }
    if (path.extname(this.imagePath) !== ".avif") {
      return this.saveImage(this.imagePath);
    }
    return this.createImageUrl();
  }

  public getImagePath(): string | null {
    return fs.existsSync(this.imagePath) ? this.imagePath : null;
  }

  public clear(): void {
    for (const filePath of this.findSavedImagePaths(app.getPath("userData"))) {
      fs.unlinkSync(filePath);
      this.logger.info(`Theme background removed from ${filePath}`);
    }
    this.imagePath = path.join(app.getPath("userData"), "theme-background.avif");
  }

  private createImageUrl(): string {
    const version = `${fs.statSync(this.imagePath).mtimeMs}-${this.revision}`;
    return `panel-background://theme-background/image?v=${version}`;
  }

  private loadBitmap(filePath: string): Buffer {
    const image = nativeImage.createFromPath(filePath);
    if (image.isEmpty()) {
      throw new Error(`Unable to load theme background image: ${filePath}`);
    }
    return image.toPNG();
  }

  private findSavedImagePaths(userDataPath: string): string[] {
    if (!fs.existsSync(userDataPath)) {
      return [];
    }
    const files = fs.readdirSync(userDataPath);
    const versionedImages = files
      .filter((file) => /^theme-background-\d+-[a-f0-9-]+\.avif$/i.test(file))
      .sort((left, right) => right.localeCompare(left))
      .map((file) => path.join(userDataPath, file));
    const legacyImages = [...IMAGE_EXTENSIONS]
      .map((extension) =>
        path.join(userDataPath, `theme-background${extension}`)
      )
      .filter((filePath) => fs.existsSync(filePath));
    return [...versionedImages, ...legacyImages];
  }
}
