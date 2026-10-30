export const MIN_INTERVAL_SECONDS = 1;

export const MAX_SYSTEM_INFO_POLL_SECONDS = 30;

export const DEFAULT_SYSTEM_INFO_POLL_SECONDS = 3;

export const MAX_REFRESH_SECONDS = 30;

export const DEFAULT_REFRESH_SECONDS = 1;

export const clampSystemInfoPollSeconds = (value?: number): number =>
  Math.max(MIN_INTERVAL_SECONDS, Math.min(MAX_SYSTEM_INFO_POLL_SECONDS, value ?? DEFAULT_SYSTEM_INFO_POLL_SECONDS));

export const clampRefreshSeconds = (value?: number): number =>
  Math.max(MIN_INTERVAL_SECONDS, Math.min(MAX_REFRESH_SECONDS, value ?? DEFAULT_REFRESH_SECONDS));
