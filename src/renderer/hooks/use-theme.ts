import { useEffect } from "react";
import { useAppSelector } from "../store/hooks";
import {
  DEFAULT_SEGMENT_BACKGROUND_OPACITY,
  DEFAULT_SEGMENT_OUTLINE_THICKNESS,
  DEFAULT_FONT_FAMILY,
} from "../../shared/utils/settings.util";

export function useSegmentBackgroundOpacity(): void {
  const segmentBackgroundOpacity = useAppSelector(
    (state) => state.settings.settings.theme?.segmentBackgroundOpacity
  );

  useEffect(() => {
    const opacity = (segmentBackgroundOpacity ?? DEFAULT_SEGMENT_BACKGROUND_OPACITY) / 100;
    document.documentElement.style.setProperty(
      "--segment-background-opacity",
      String(opacity)
    );
  }, [segmentBackgroundOpacity]);
}

export function useSegmentOutlineThickness(): void {
  const segmentOutlineThickness = useAppSelector(
    (state) => state.settings.settings.theme?.segmentOutlineThickness
  );

  useEffect(() => {
    const thickness = segmentOutlineThickness ?? DEFAULT_SEGMENT_OUTLINE_THICKNESS;
    document.documentElement.style.setProperty(
      "--segment-outline-thickness",
      `${thickness}px`
    );
  }, [segmentOutlineThickness]);
}

export function useFontFamily(): void {
  const fontFamily = useAppSelector(
    (state) => state.settings.settings.theme?.fontFamily
  );

  useEffect(() => {
    const font = fontFamily ?? DEFAULT_FONT_FAMILY;
    document.documentElement.style.setProperty("--font-family", font);
  }, [fontFamily]);
}

export function useTheme(): void {
  useSegmentBackgroundOpacity();
  useSegmentOutlineThickness();
  useFontFamily();
}
