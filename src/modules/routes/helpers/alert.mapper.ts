import type {
  OtpAlert,
  OtpTranslatedString,
} from '../../otp/interfaces/otp-plan.interface';
import type { AlertResponseDto } from '../dto/alert-response.dto';
import { AlertCause } from '../enums/alert-cause.enum';
import { AlertEffect } from '../enums/alert-effect.enum';
import { AlertSeverity } from '../enums/alert-severity.enum';
import { alertEntityIds, type OtpIdLookup } from './otp-id-lookup';
import { toUtcIso } from './time.helper';

const RELAY_PREFIX = 'Alert:';

/**
 * `<feed>:<entity id>` from OTP's Relay id, the base64 of
 * `Alert:<feed>:<entity id>`. An id in another format is kept as it is.
 */
export function alertIdOf(otpId: string): string {
  const decoded = Buffer.from(otpId, 'base64').toString('utf8');
  return decoded.startsWith(RELAY_PREFIX)
    ? decoded.slice(RELAY_PREFIX.length)
    : otpId;
}

function enumValue<E extends Record<string, string>>(
  values: E,
  value: string | null,
  fallback: E[keyof E],
): E[keyof E] {
  return value !== null && Object.values(values).includes(value)
    ? (value as E[keyof E])
    : fallback;
}

/**
 * The text that OTP picked by default (`picked`), with its language tag, out
 * of what the operator sent. Null if the operator sent no text at all: OTP
 * fills a missing header with the description and the other way round, so
 * `picked` alone cannot tell.
 */
function sentText(
  translations: OtpTranslatedString[],
  picked: string | null,
): OtpTranslatedString | null {
  const texts = translations.filter((translation) => translation.text);
  return (
    texts.find((translation) => translation.text === picked) ?? texts[0] ?? null
  );
}

/**
 * The activity period that applies at `at` (ms): the one it falls in, else
 * the next one to start, else the first.
 */
function periodAt(
  periods: OtpAlert['activityPeriods'],
  at: number,
): { start: string | null; end: string | null } | null {
  const startOf = (p: { start: string | null }) =>
    p.start === null ? -Infinity : Date.parse(p.start);
  const endOf = (p: { end: string | null }) =>
    p.end === null ? Infinity : Date.parse(p.end);

  return (
    periods.find((p) => startOf(p) <= at && at <= endOf(p)) ??
    periods
      .filter((p) => startOf(p) > at)
      .sort((a, b) => startOf(a) - startOf(b))[0] ??
    periods[0] ??
    null
  );
}

const unique = (ids: (string | null)[]): string[] => [
  ...new Set(ids.filter((id): id is string => id !== null)),
];

/** An OTP alert of a leg that starts at `at` (ms), in our format. */
export function toAlert(
  alert: OtpAlert,
  lookup: OtpIdLookup,
  at: number,
): AlertResponseDto {
  const header = sentText(
    alert.alertHeaderTextTranslations,
    alert.alertHeaderText,
  );
  const description = sentText(
    alert.alertDescriptionTextTranslations,
    alert.alertDescriptionText,
  );
  const period = periodAt(alert.activityPeriods, at);
  const entities = alertEntityIds(alert);

  return {
    id: alertIdOf(alert.id),
    effect: enumValue(
      AlertEffect,
      alert.alertEffect,
      AlertEffect.UNKNOWN_EFFECT,
    ),
    cause: enumValue(AlertCause, alert.alertCause, AlertCause.UNKNOWN_CAUSE),
    severity: enumValue(
      AlertSeverity,
      alert.alertSeverityLevel,
      AlertSeverity.UNKNOWN_SEVERITY,
    ),
    header: header?.text ?? null,
    description: description?.text ?? null,
    language: header?.language || description?.language || null,
    url: alert.alertUrl || null,
    activeFrom: period?.start ? toUtcIso(period.start) : null,
    activeUntil: period?.end ? toUtcIso(period.end) : null,
    routeIds: unique(entities.routes.map((id) => lookup.routeId(id))),
    stopIds: unique(entities.stops.flatMap((id) => lookup.stopIds(id))),
  };
}

/** The alerts of a leg, each one once. */
export function toAlerts(
  alerts: (OtpAlert | null)[] | null,
  lookup: OtpIdLookup,
  at: number,
): AlertResponseDto[] {
  const byId = new Map<string, AlertResponseDto>();
  for (const alert of alerts ?? []) {
    if (!alert) continue;
    const response = toAlert(alert, lookup, at);
    if (!byId.has(response.id)) byId.set(response.id, response);
  }
  return [...byId.values()];
}
