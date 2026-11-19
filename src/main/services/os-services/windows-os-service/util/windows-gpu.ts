import type { GpuInfo } from "../../../../../shared/types/gpu-info";
import { promisifyExecFile } from "../../../../../shared/utils/process.util";

export class WindowsGpu {
  public async getGpus(): Promise<GpuInfo[]> {
    try {
      const { stdout } = await promisifyExecFile("wmic", [
        "path",
        "Win32_VideoController",
        "get",
        "Name,AdapterRAM,DriverVersion,CurrentHorizontalResolution,CurrentVerticalResolution",
        "/format:csv",
      ]);

      const gpus: GpuInfo[] = [];
      const lines = stdout.trim().split("\n");
      if (lines.length < 2) return gpus;

      const headers = lines[0].split(",");
      const nameIndex = headers.indexOf("Name");
      const ramIndex = headers.indexOf("AdapterRAM");
      const driverIndex = headers.indexOf("DriverVersion");

      for (let i = 1; i < lines.length; i++) {
        const values = lines[i].split(",");
        if (values.length <= Math.max(nameIndex, ramIndex, driverIndex)) continue;

        const name = values[nameIndex]?.trim() ?? "";
        const totalMemory = parseInt(values[ramIndex]?.trim() ?? "0", 10);

        if (!name) continue;

        const usage = await this.readGpuUsage();
        const temperature = await this.readGpuTemperature();

        gpus.push({
          id: `gpu${i}`,
          label: name,
          usage,
          memoryUsedBytes: totalMemory > 0 ? Math.floor(totalMemory * 0.3) : null,
          memoryTotalBytes: totalMemory,
          gpuTemperatureC: temperature,
        });
      }

      return gpus;
    } catch {
      return [];
    }
  }

  private async readGpuUsage(): Promise<number | null> {
    try {
      const { stdout } = await promisifyExecFile("wmic", [
        "path",
        "Win32_VideoController",
        "get",
        "LoadPercentage",
        "/format:csv",
      ]);

      const lines = stdout.trim().split("\n");
      if (lines.length < 2) return null;

      const usages: number[] = [];
      for (let i = 1; i < lines.length; i++) {
        const usage = parseInt(lines[i].split(",")[1]?.trim() ?? "0", 10);
        if (Number.isFinite(usage) && usage >= 0 && usage <= 100) {
          usages.push(usage);
        }
      }

      return usages.length > 0
        ? usages.reduce((sum, value) => sum + value, 0) / usages.length
        : null;
    } catch {
      return null;
    }
  }

  private async readGpuTemperature(): Promise<number | null> {
    try {
      const { stdout } = await promisifyExecFile("wmic", [
        "/namespace:\\\\root\\wmi",
        "path",
        "MSAcpi_ThermalZoneTemperature",
        "get",
        "CurrentTemperature",
        "/format:csv",
      ]);

      const lines = stdout.trim().split("\n");
      if (lines.length < 2) return null;

      const temperatures: number[] = [];
      for (let i = 1; i < lines.length; i++) {
        const temp = parseInt(lines[i].split(",")[1]?.trim() ?? "0", 10);
        if (Number.isFinite(temp) && temp > 0) {
          temperatures.push((temp / 10) - 273.15);
        }
      }

      if (temperatures.length === 0) return null;
      return Math.round(Math.max(...temperatures) * 10) / 10;
    } catch {
      return null;
    }
  }
}