import type { PanelApi } from "../main/preload";

declare global {
  interface Window {
    panel?: PanelApi;
  }
}

export {};
