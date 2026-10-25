import { contextBridge } from "electron";

const api = {
  platform: process.platform,
  versions: {
    electron: process.versions.electron,
    node: process.versions.node,
    chrome: process.versions.chrome,
  },
};

export type PanelApi = typeof api;

contextBridge.exposeInMainWorld("panel", api);
