import type React from "react";
import { LayoutBackground } from "../../shared/types";

export function getLayoutBackgroundImage(
  background: LayoutBackground | undefined,
  useDesktopBackground: boolean | undefined,
  desktopBackground: string | null | undefined,
  currentGameArtwork: string | undefined,
  themeBackground: string | null | undefined
): string | undefined {
  return background === "current-game"
    ? currentGameArtwork ??
        (useDesktopBackground
          ? desktopBackground ?? undefined
          : themeBackground ?? undefined)
    : background === "loading-app"
      ? "#000000"
      : useDesktopBackground
        ? desktopBackground ?? undefined
        : themeBackground ?? undefined;
}

export function getLayoutBackgroundStyle(
  background: LayoutBackground | undefined,
  useDesktopBackground: boolean | undefined,
  desktopBackground: string | null | undefined,
  currentGameArtwork: string | undefined,
  themeBackground: string | null | undefined
): React.CSSProperties | undefined {
  if (background === "loading-app") {
    return {
      backgroundColor: "#000000",
    };
  }

  const image = getLayoutBackgroundImage(
    background,
    useDesktopBackground,
    desktopBackground,
    currentGameArtwork,
    themeBackground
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
