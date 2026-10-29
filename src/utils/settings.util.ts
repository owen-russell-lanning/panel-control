export const MIN_INTERVAL_SECONDS = 1;

export const MAX_POLL_SECONDS = 30;

export const DEFAULT_POLL_SECONDS = 3;

export const MAX_REFRESH_SECONDS = 30;

export const DEFAULT_REFRESH_SECONDS = 1;

export const clampPollSeconds = (value?: number): number =>
  Math.max(MIN_INTERVAL_SECONDS, Math.min(MAX_POLL_SECONDS, value ?? DEFAULT_POLL_SECONDS));

export const clampRefreshSeconds = (value?: number): number =>
  Math.max(MIN_INTERVAL_SECONDS, Math.min(MAX_REFRESH_SECONDS, value ?? DEFAULT_REFRESH_SECONDS));
