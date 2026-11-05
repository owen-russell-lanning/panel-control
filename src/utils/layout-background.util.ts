import type React from "react";
import { LayoutBackground } from "../types";

export function getLayoutBackgroundImage(
  background: LayoutBackground | undefined,
  useDesktopBackground: boolean | undefined,
  desktopBackground: string | null | undefined,
  currentGameArtwork: string | undefined
): string | undefined {
  return background === "current-game"
    ? currentGameArtwork ??
        (useDesktopBackground ? desktopBackground ?? undefined : undefined)
    : useDesktopBackground
      ? desktopBackground ?? undefined
      : undefined;
}

export function getLayoutBackgroundStyle(
  background: LayoutBackground | undefined,
  useDesktopBackground: boolean | undefined,
  desktopBackground: string | null | undefined,
  currentGameArtwork: string | undefined
): React.CSSProperties | undefined {
  const image = getLayoutBackgroundImage(
    background,
    useDesktopBackground,
    desktopBackground,
    currentGameArtwork
  );
  if (!image) {
    return undefined;
  }
  return {
    backgroundImage: `linear-gradient(rgba(0, 0, 0, 0.45), rgba(0, 0, 0, 0.45)), url("${image}")`,
    backgroundSize: "cover",
    backgroundPosition: "center",
  };
}
