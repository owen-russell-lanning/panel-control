import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("discordAuth", {
  authorize: (clientSecret: string): Promise<boolean> =>
    ipcRenderer.invoke("discord-mic:authorize", clientSecret),
  close: (): void => ipcRenderer.send("discord-mic:auth-window:close"),
});
