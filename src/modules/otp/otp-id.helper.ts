/**
 * OpenTripPlanner names everything `feedId:sourceId`, e.g. `fgc:PR1`,
 * this file contains a function to join them and  another one tosplit them.
 */
export function toOtpId(feedId: string, sourceId: string): string {
  return `${feedId}:${sourceId}`;
}

export function fromOtpId(
  otpId: string,
): { feedId: string; sourceId: string } | null {
  const colon = otpId.indexOf(':');
  if (colon <= 0) {
    return null;
  }
  return { feedId: otpId.slice(0, colon), sourceId: otpId.slice(colon + 1) };
}
