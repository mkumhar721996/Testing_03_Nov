/** Retries after the first attempt; a delivery is tried at most 1 + ALERT_MAX_RETRIES times. */
export const ALERT_MAX_RETRIES = 3;
export const ALERT_BACKOFF_MS = [1000, 2000, 4000];
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
