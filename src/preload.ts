import { contextBridge, ipcRenderer } from "electron";
import { ApplicationSettings, DisplayInfo } from "./types";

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
};

export type PanelApi = typeof api;

contextBridge.exposeInMainWorld("panel", api);
