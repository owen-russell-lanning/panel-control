import type { PanelApi } from "./preload";

declare global {
  interface Window {
    panel?: PanelApi;
  }
}

export {};
