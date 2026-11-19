import type { CpuTimes } from "../../../../../shared/types/cpu-info";
import { Cpu } from "../../util/cpu";
import { promisifyExecFile } from "../../../../../shared/utils/process.util";

export class WindowsCpu extends Cpu {
  constructor() {
    super({
      readCpuTimes,
      readCpuSpeedMHz,
      readCpuTemperatureC,
    });
  }
}

async function readCpuTimes(): Promise<Map<string, CpuTimes>> {
  try {
    const { stdout } = await promisifyExecFile("wmic", [
      "cpu",
      "get",
      "Id,PercentProcessorTime,PercentIdleTime",
      "/format:csv",
    ]);

    const times = new Map<string, CpuTimes>();
    const lines = stdout.trim().split("\n");
    if (lines.length < 2) return times;

    const headers = lines[0].split(",");
    const nodeIndex = headers.indexOf("Node");
    const idleIndex = headers.indexOf("PercentIdleTime");
    const usageIndex = headers.indexOf("PercentProcessorTime");

    for (let i = 1; i < lines.length; i++) {
      const values = lines[i].split(",");
      if (values.length <= Math.max(nodeIndex, idleIndex, usageIndex)) continue;

      const cpuId = values[nodeIndex]?.trim();
      const idle = parseFloat(values[idleIndex] ?? "0");
      const usage = parseFloat(values[usageIndex] ?? "0");

      if (!cpuId) continue;
      const name = `cpu${cpuId}`;

      times.set(name, {
        idle: Math.round(idle * 10000),
        total: Math.round((idle + usage) * 10000),
      });
    }

    return times;
  } catch {
    return new Map();
  }
}

async function readCpuSpeedMHz(): Promise<number> {
  try {
    const { stdout } = await promisifyExecFile("wmic", [
      "cpu",
      "get",
      "CurrentClockSpeed",
      "/format:csv",
    ]);

    const lines = stdout.trim().split("\n");
    if (lines.length < 2) return 0;

    const speeds: number[] = [];
    for (let i = 1; i < lines.length; i++) {
      const speed = parseInt(lines[i].split(",")[1]?.trim() ?? "0", 10);
      if (Number.isFinite(speed) && speed > 0) {
        speeds.push(speed);
      }
    }

    return speeds.length > 0
      ? speeds.reduce((sum, value) => sum + value, 0) / speeds.length
      : 0;
  } catch {
    return 0;
  }
}

async function readCpuTemperatureC(): Promise<number | null> {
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