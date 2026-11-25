import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("rawgDialog", {
  save: (apiKey: string | null): Promise<string | null> =>
    ipcRenderer.invoke("rawg:dialog:save", apiKey),
  close: (): void => ipcRenderer.send("rawg:dialog:close"),
});