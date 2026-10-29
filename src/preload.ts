import { contextBridge, ipcRenderer } from "electron";
import {
  ApplicationSettings,
  DiskInfo,
  DisplayInfo,
  GpuInfo,
  Layout,
  SystemMetrics,
} from "./types";

const api = {
  platform: process.platform,
  versions: {
    electron: process.versions.electron,
    node: process.versions.node,
    chrome: process.versions.chrome,
  },
  settings: {
    get: (): Promise<ApplicationSettings> => ipcRenderer.invoke("settings:get"),
    save: (settings: ApplicationSettings): Promise<ApplicationSettings> =>
      ipcRenderer.invoke("settings:save", settings),
  },
  display: {
    list: (): Promise<DisplayInfo[]> => ipcRenderer.invoke("display:list"),
  },
  system: {
    getDisks: (): Promise<DiskInfo[]> => ipcRenderer.invoke("system:disks"),
    getGpus: (): Promise<GpuInfo[]> => ipcRenderer.invoke("system:gpus"),
    getMetrics: (): Promise<SystemMetrics> =>
      ipcRenderer.invoke("system:metrics:get"),
    onMetrics: (callback: (metrics: SystemMetrics) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, metrics: SystemMetrics) =>
        callback(metrics);
      ipcRenderer.on("system:metrics", listener);
      return () => ipcRenderer.removeListener("system:metrics", listener);
    },
  },
  layout: {
    list: (): Promise<Layout[]> => ipcRenderer.invoke("layout:list"),
    get: (id: string): Promise<Layout | undefined> =>
      ipcRenderer.invoke("layout:get", id),
    save: (layout: Layout): Promise<Layout> =>
      ipcRenderer.invoke("layout:save", layout),
  },
};

export type PanelApi = typeof api;

contextBridge.exposeInMainWorld("panel", api);
