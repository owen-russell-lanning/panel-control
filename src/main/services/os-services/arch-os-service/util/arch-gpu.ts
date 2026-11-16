import type { GpuInfo } from "../../../../../shared/types/gpu-info";
import * as fs from "node:fs/promises";
import {
  buildLabel,
  getVendorName,
  LspciEntry,
  parseUsage,
  sortGpus,
  subsystemModel,
} from "../../util/gpu.util";
import { readText } from "../../../../../shared/utils/fs.util";
import { promisifyExecFile } from "../../../../../shared/utils/process.util";

const TEMPERATURE_FILE = /^temp\d+_input$/;
const MAX_TEMPERATURE_CELSIUS = 150;

export class ArchGpu {
  public async getGpus(): Promise<GpuInfo[]> {
    const pciEntries = await this.lspciEntries();
    const cardNames = await this.readCardNames();
    const gpus: GpuInfo[] = [];

    for (const cardName of cardNames) {
      const gpu = await this.processCard(cardName, pciEntries);
      if (gpu) gpus.push(gpu);
    }

    return sortGpus(gpus);
  }

  private async readCardNames(): Promise<string[]> {
    let cardNames: string[];
    try {
      cardNames = await fs.readdir("/sys/class/drm");
    } catch {
      return [];
    }
    return cardNames.filter(
      (name) => name.startsWith("card") && !name.includes("-")
    );
  }

  private async processCard(
    cardName: string,
    pciEntries: Map<string, LspciEntry>
  ): Promise<GpuInfo | null> {
    const devicePath = `/sys/class/drm/${cardName}/device`;
    let deviceExists: boolean;
    try {
      await fs.access(devicePath);
      deviceExists = true;
    } catch {
      return null;
    }

    const pciAddress = await this.readPciAddress(devicePath);
    const vendor = await readText(`${devicePath}/vendor`);
    const vendorName = getVendorName(vendor);
    const productName =
      (await readText(`${devicePath}/product_name`)) ??
      (await readText(`${devicePath}/model_name`));

    const pciEntry = pciAddress ? pciEntries.get(pciAddress) : undefined;
    const label = buildLabel({
      pciEntry,
      productName,
      pciAddress,
      vendorName,
    });

    const usage = await this.readUsage(devicePath);
    const memory = await this.readMemory(devicePath);
    const gpuTemperatureC = await this.readGpuTemperatureFromDeviceHwmon(
      devicePath
    );

    return {
      id: cardName,
      label,
      usage,
      memoryUsedBytes: memory.usedBytes,
      memoryTotalBytes: memory.totalBytes,
      gpuTemperatureC,
    };
  }

  private async readPciAddress(devicePath: string): Promise<string | undefined> {
    try {
      const realPath = await fs.realpath(devicePath);
      const parts = realPath.split("/");
      return parts[parts.length - 1]?.toLowerCase();
    } catch {
      return undefined;
    }
  }

  private async readUsage(devicePath: string): Promise<number | null> {
    const usageText = await readText(`${devicePath}/gpu_busy_percent`);
    return usageText ? parseUsage(usageText) : null;
  }

  private async readMemory(devicePath: string): Promise<{
    usedBytes: number | null;
    totalBytes: number;
  }> {
    const memoryTotalText = await readText(
      `${devicePath}/mem_info_vram_total`
    );
    const memoryUsedText = await readText(`${devicePath}/mem_info_vram_used`);
    const totalBytes = memoryTotalText ? parseInt(memoryTotalText, 10) : 0;
    const used = memoryUsedText ? parseInt(memoryUsedText, 10) : null;
    const usedBytes =
      totalBytes > 0 && used !== null ? used : null;
    return { usedBytes, totalBytes };
  }

  public async lspciEntries(): Promise<Map<string, LspciEntry>> {
    let output: string;
    try {
      const { stdout } = await promisifyExecFile("lspci", ["-k", "-D"]);
      output = stdout;
    } catch {
      return new Map();
    }

    const deviceRegex = /^([0-9a-f]{4}:[0-9a-f]{2}:[0-9a-f]{2}\.[0-7])\s+[^:]+:\s+(.+?)(?:\s+\(rev [^)]+\))?$/;
    const entries = new Map<string, LspciEntry>();
    let currentAddress: string | null = null;
    let currentName: string | null = null;
    let currentSubsystem: string | null = null;

    const saveEntry = () => {
      if (currentAddress && currentName) {
        entries.set(currentAddress, {
          name: currentName,
          subsystem: currentSubsystem,
        });
      }
      currentAddress = null;
      currentName = null;
      currentSubsystem = null;
    };

    for (const line of output.split("\n")) {
      if (!line.trim()) {
        saveEntry();
        continue;
      }
      const deviceMatch = deviceRegex.exec(line);
      if (deviceMatch) {
        saveEntry();
        currentAddress = deviceMatch[1].toLowerCase();
        currentName = deviceMatch[2];
        currentSubsystem = null;
      } else if (line.startsWith("\tSubsystem:")) {
        currentSubsystem = line.slice("\tSubsystem:".length).trim();
      }
    }
    saveEntry();
    return entries;
  }

  public async readGpuTemperatureFromDeviceHwmon(
    devicePath: string
  ): Promise<number | null> {
    const temperatures: number[] = [];
    const hwmonPath = `${devicePath}/hwmon`;
    let sensorNames: string[];
    try {
      sensorNames = await fs.readdir(hwmonPath);
    } catch {
      return null;
    }

    for (const sensorName of sensorNames) {
      const sensorPath = `${hwmonPath}/${sensorName}`;
      let isDirectory: boolean;
      try {
        const stat = await fs.stat(sensorPath);
        isDirectory = stat.isDirectory();
      } catch {
        continue;
      }
      if (!isDirectory) continue;

      let files: string[];
      try {
        files = await fs.readdir(sensorPath);
      } catch {
        continue;
      }

      for (const file of files) {
        if (!TEMPERATURE_FILE.test(file)) continue;
        const value = await this.readTemperature(`${sensorPath}/${file}`);
        if (value !== null) temperatures.push(value);
      }
    }

    if (temperatures.length === 0) return null;
    return Math.round(Math.max(...temperatures) * 10) / 10;
  }

  public async readTemperature(path: string): Promise<number | null> {
    try {
      const text = (await fs.readFile(path, "utf8")).trim();
      if (!text) return null;
      const value = Number(text) / 1000;
      if (
        !Number.isFinite(value) ||
        value < 0 ||
        value > MAX_TEMPERATURE_CELSIUS
      ) {
        return null;
      }
      return value;
    } catch {
      return null;
    }
  }
}
