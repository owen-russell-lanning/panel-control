import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("steamDialog", {
  save: (apiKey: string | null): Promise<string | null> =>
    ipcRenderer.invoke("steam:dialog:save", apiKey),
  close: (): void => ipcRenderer.send("steam:dialog:close"),
});