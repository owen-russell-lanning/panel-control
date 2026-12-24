import { useEffect } from "react";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import {
  setDesktopBackground,
  loadDesktopBackground,
  loadThemeBackground,
} from "../store";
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

export function useDesktopBackground(): void {
  const dispatch = useAppDispatch();
  const useDesktopBackgroundSetting = useAppSelector(
    (state) => state.settings.settings.theme?.useDesktopBackground
  );
  const desktopBackground = useAppSelector((state) => state.ui.desktopBackground);

  useEffect(() => {
    if (!useDesktopBackgroundSetting) {
      dispatch(setDesktopBackground(null));
      return;
    }
    if (desktopBackground || !window.panel?.desktopBackground) {
      return;
    }

    let active = true;
    const refreshBackground = (): void => {
      void dispatch(loadDesktopBackground())
        .unwrap()
        .catch((error: unknown) => {
          if (active) {
            console.warn("Failed to load desktop background:", error);
          }
        });
    };
    refreshBackground();
    const retryTimer = window.setInterval(refreshBackground, 10_000);
    return () => {
      active = false;
      window.clearInterval(retryTimer);
    };
  }, [desktopBackground, dispatch, useDesktopBackgroundSetting]);
}

export function useTheme(): void {
  useSegmentBackgroundOpacity();
  useSegmentOutlineThickness();
  useFontFamily();
  useDesktopBackground();
  useThemeBackground();
}

export function useThemeBackground(): void {
  const dispatch = useAppDispatch();

  useEffect(() => {
    void dispatch(loadThemeBackground()).unwrap().catch((error: unknown) => {
      console.error("Failed to load theme background:", error);
    });
  }, [dispatch]);
}
