import { RefObject, useLayoutEffect, useState } from "react";
import { DEFAULT_HIGHLIGHT_COLOR } from "../../shared/utils/color.util";

export function useAccentColor(
  elementRef: RefObject<HTMLElement | null>
): string {
  const [color, setColor] = useState(DEFAULT_HIGHLIGHT_COLOR);

  useLayoutEffect(() => {
    const element = elementRef.current;
    if (!element) {
      return;
    }
    const nextColor =
      getComputedStyle(element).getPropertyValue("--bs-primary").trim() ||
      DEFAULT_HIGHLIGHT_COLOR;
    setColor((currentColor) =>
      currentColor === nextColor ? currentColor : nextColor
    );
  });

  return color;
}
