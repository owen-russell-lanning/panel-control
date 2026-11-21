export const MIN_SYSTEM_INFO_POLL_SECONDS = 0.1;

export const MAX_SYSTEM_INFO_POLL_SECONDS = 10;

export const DEFAULT_SYSTEM_INFO_POLL_SECONDS = 1;

export const SYSTEM_INFO_POLL_STEP_SECONDS = 0.1;

export const clampSystemInfoPollSeconds = (value?: number): number => {
  const seconds = Math.round((value ?? DEFAULT_SYSTEM_INFO_POLL_SECONDS) * 10) / 10;
  return Math.max(
    MIN_SYSTEM_INFO_POLL_SECONDS,
    Math.min(MAX_SYSTEM_INFO_POLL_SECONDS, seconds)
  );
};

export const MIN_SEGMENT_BACKGROUND_OPACITY = 0;

export const MAX_SEGMENT_BACKGROUND_OPACITY = 100;

export const DEFAULT_SEGMENT_BACKGROUND_OPACITY = 100;

export const SEGMENT_BACKGROUND_OPACITY_STEP = 1;

export const clampSegmentBackgroundOpacity = (value?: number): number => {
  const opacity = Math.round(value ?? DEFAULT_SEGMENT_BACKGROUND_OPACITY);
  return Math.max(
    MIN_SEGMENT_BACKGROUND_OPACITY,
    Math.min(MAX_SEGMENT_BACKGROUND_OPACITY, opacity)
  );
};

export const MIN_SEGMENT_OUTLINE_THICKNESS = 0;

export const MAX_SEGMENT_OUTLINE_THICKNESS = 10;

export const DEFAULT_SEGMENT_OUTLINE_THICKNESS = 0;

export const SEGMENT_OUTLINE_THICKNESS_STEP = 1;

export const clampSegmentOutlineThickness = (value?: number): number => {
  const thickness = Math.round(value ?? DEFAULT_SEGMENT_OUTLINE_THICKNESS);
  return Math.max(
    MIN_SEGMENT_OUTLINE_THICKNESS,
    Math.min(MAX_SEGMENT_OUTLINE_THICKNESS, thickness)
  );
};

export const DEFAULT_FONT_FAMILY = "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
