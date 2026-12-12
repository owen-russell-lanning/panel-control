import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("discordAuth", {
  authorize: (clientId: string, clientSecret: string): Promise<boolean> =>
    ipcRenderer.invoke("discord-mic:authorize", clientId, clientSecret),
  close: (): void => ipcRenderer.send("discord-mic:auth-window:close"),
});
