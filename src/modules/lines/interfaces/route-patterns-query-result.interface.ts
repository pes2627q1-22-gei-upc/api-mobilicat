import type { OtpPattern } from './otp-pattern.interface';

/** What the OTP GraphQL API returns for the patterns of a route. */
export interface RoutePatternsQueryResult {
  route: { patterns: OtpPattern[] } | null;
}
