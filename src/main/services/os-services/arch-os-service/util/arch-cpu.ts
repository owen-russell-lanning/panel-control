import type { CpuTimes } from "../../../../../shared/types/cpu-info";
import * as fs from "node:fs/promises";
import { Cpu } from "../../util/cpu";

const CPU_SENSOR_NAMES = ["coretemp", "k10temp", "zenpower", "cpu"];
const TEMPERATURE_FILE = /^temp\d+_input$/;
const MAX_TEMPERATURE_CELSIUS = 150;

export class ArchCpu extends Cpu {
  constructor() {
    super({
      readCpuTimes,
      readCpuSpeedMHz,
      readCpuTemperatureC,
    });
  }
}

async function readCpuTimes(): Promise<Map<string, CpuTimes>> {
  const stat = await fs.readFile("/proc/stat", "utf8");
  const times = new Map<string, CpuTimes>();
  for (const line of stat.split("\n")) {
    const fields = line.split(/\s+/);
    const name = fields[0];
    if (!name?.startsWith("cpu")) continue;
    const values = fields
      .slice(1)
      .map(Number)
      .filter((value) => Number.isFinite(value));
    if (values.length < 4) continue;
    const idle = values[3] + (values[4] ?? 0);
    const total = values.reduce((sum, value) => sum + value, 0);
    times.set(name, { idle, total });
  }
  return times;
}

async function readCpuSpeedMHz(): Promise<number> {
  const cpuinfo = await fs.readFile("/proc/cpuinfo", "utf8");
  const speeds: number[] = [];
  for (const line of cpuinfo.split("\n")) {
    const match = /^cpu MHz\s*:\s*([\d.]+)/.exec(line);
    if (match) {
      const value = Number(match[1]);
      if (Number.isFinite(value)) {
        speeds.push(value);
      }
    }
  }
  return speeds.length > 0
    ? speeds.reduce((sum, value) => sum + value, 0) / speeds.length
    : 0;
}

async function readCpuTemperatureC(): Promise<number | null> {
  const temperatures: number[] = [];

  try {
    for (const sensor of await fs.readdir("/sys/class/hwmon")) {
      const sensorPath = `/sys/class/hwmon/${sensor}`;
      let name = "";
      try {
        name = (await fs.readFile(`${sensorPath}/name`, "utf8")).trim();
      } catch {
        continue;
      }
      if (
        !CPU_SENSOR_NAMES.some((prefix) =>
          name.toLowerCase().startsWith(prefix)
        )
      ) {
        continue;
      }
      for (const file of await fs.readdir(sensorPath)) {
        if (!TEMPERATURE_FILE.test(file)) continue;
        const value = await readTemperature(`${sensorPath}/${file}`);
        if (value !== null) temperatures.push(value);
      }
    }
  } catch {
    // /sys/class/hwmon may not exist.
  }

  try {
    for (const zone of await fs.readdir("/sys/class/thermal")) {
      if (!zone.startsWith("thermal_zone")) continue;
      const zonePath = `/sys/class/thermal/${zone}`;
      let type = "";
      try {
        type = (await fs.readFile(`${zonePath}/type`, "utf8")).trim();
      } catch {
        continue;
      }
      const lowerType = type.toLowerCase();
      if (!lowerType.includes("cpu") && !lowerType.includes("package"))
        continue;
      const value = await readTemperature(`${zonePath}/temp`);
      if (value !== null) temperatures.push(value);
    }
  } catch {
    // /sys/class/thermal may not exist.
  }

  if (temperatures.length === 0) return null;
  return Math.round(Math.max(...temperatures) * 10) / 10;
}

async function readTemperature(path: string): Promise<number | null> {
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
