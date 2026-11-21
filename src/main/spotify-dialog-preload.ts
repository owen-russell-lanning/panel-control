import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("spotifyDialog", {
  save: (clientId: string | null, clientSecret: string | null): Promise<{ clientId: string | null; clientSecret: string | null }> =>
    ipcRenderer.invoke("spotify:dialog:save", clientId, clientSecret),
  close: (): void => ipcRenderer.send("spotify:dialog:close"),
});