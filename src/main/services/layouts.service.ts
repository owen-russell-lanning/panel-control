import { app } from "electron";
import { randomUUID } from "crypto";
import * as fs from "fs";
import * as path from "path";
import * as winston from "winston";
import { Layout } from "../../shared/types";

export class LayoutsService {
  private readonly directoryPath: string;

  constructor(
    private readonly logger: winston.Logger,
    directoryPath?: string
  ) {
    this.directoryPath =
      directoryPath ?? path.join(app.getPath("userData"), "layouts");
  }

  public getLayouts(): Layout[] {
    if (!fs.existsSync(this.directoryPath)) {
      return [];
    }

    const layouts: Layout[] = [];
    for (const file of fs.readdirSync(this.directoryPath)) {
      if (!file.endsWith(".json")) {
        continue;
      }
      const layout = this.readLayoutFile(path.join(this.directoryPath, file));
      if (layout) {
        layouts.push(layout);
      }
    }
    return layouts;
  }

  public getLayout(id: string): Layout | undefined {
    const filePath = this.getLayoutPath(id);
    if (!fs.existsSync(filePath)) {
      return undefined;
    }
    return this.readLayoutFile(filePath);
  }

  public saveLayout(layout: Layout): Layout {
    const savedLayout: Layout = {
      ...layout,
      id: layout.id || randomUUID(),
    };

    fs.mkdirSync(this.directoryPath, { recursive: true });
    const filePath = this.getLayoutPath(savedLayout.id);
    fs.writeFileSync(filePath, JSON.stringify(savedLayout, null, 2), "utf-8");
    this.logger.info(`Layout saved to ${filePath}`);
    return savedLayout;
  }

  public deleteLayout(id: string): void {
    const filePath = this.getLayoutPath(id);
    if (!fs.existsSync(filePath)) {
      return;
    }
    fs.rmSync(filePath);
    this.logger.info(`Layout deleted from ${filePath}`);
  }

  private readLayoutFile(filePath: string): Layout | undefined {
    try {
      const content = fs.readFileSync(filePath, "utf-8");
      const layout = JSON.parse(content) as Layout;
      return { ...layout, segments: layout.segments ?? [] };
    } catch (error) {
      this.logger.warn(`Failed to read layout file ${filePath}: ${error}`);
      return undefined;
    }
  }

  private getLayoutPath(id: string): string {
    return path.join(this.directoryPath, `${path.basename(id)}.json`);
  }
}
