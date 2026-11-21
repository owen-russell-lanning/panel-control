import type { PanelApi } from "../main/preload";

declare global {
  interface Window {
    panel?: PanelApi;
  }
}

declare module "*.png" {
  const value: string;
  export default value;
}

declare module "*.svg" {
  const value: string;
  export default value;
}

// Relative imports for assets
declare module "./*.png" {
  const value: string;
  export default value;
}

declare module "./*.svg" {
  const value: string;
  export default value;
}

declare module "../*.png" {
  const value: string;
  export default value;
}

declare module "../*.svg" {
  const value: string;
  export default value;
}

declare module "../../*.png" {
  const value: string;
  export default value;
}

declare module "../../*.svg" {
  const value: string;
  export default value;
}

declare module "../../../*.png" {
  const value: string;
  export default value;
}

declare module "../../../*.svg" {
  const value: string;
  export default value;
}

export {};
