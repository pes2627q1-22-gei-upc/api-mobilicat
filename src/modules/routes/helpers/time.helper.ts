/** An OffsetDateTime of OTP as ISO 8601 in UTC, without milliseconds if 0. */
export function toUtcIso(offsetDateTime: string): string {
  return new Date(offsetDateTime).toISOString().replace('.000Z', 'Z');
}

/** Whole seconds from one ISO time to another, never negative. */
export function secondsBetween(from: string, to: string): number {
  return Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 1000));
}
