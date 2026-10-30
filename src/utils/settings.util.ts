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
