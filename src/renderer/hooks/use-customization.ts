import { useEffect } from "react";
import { useAppSelector } from "../store/hooks";
import { DEFAULT_HIGHLIGHT_COLOR, hexToRgbTriplet } from "../../shared/utils/color.util";

export function useHighlightColor(): void {
  const highlightColor = useAppSelector(
    (state) => state.settings.settings.theme?.highlightColor
  );

  useEffect(() => {
    const color = highlightColor ?? DEFAULT_HIGHLIGHT_COLOR;
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty("--bs-primary", color);
    rootStyle.setProperty("--bs-primary-rgb", hexToRgbTriplet(color));
    rootStyle.setProperty("--theme-highlight-color", color);
  }, [highlightColor]);
}

export function useCustomization(): void {
  useHighlightColor();
}
