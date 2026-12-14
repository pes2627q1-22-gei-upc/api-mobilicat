import { TRoute } from '../../../database/enums';
import {
  SAFE_ARRIVAL_SECONDS,
  TIGHT_TRANSFER_SECONDS,
} from '../arrival-estimate.constants';
import type { ArrivalEstimateResponseDto } from '../dto/arrival-estimate-response.dto';
import type { StretchResponseDto } from '../dto/stretch-response.dto';
import { ArrivalLevel, TransferRisk } from '../enums/arrival-estimate.enum';
import { StretchMode } from '../enums/stretch-mode.enum';
import { toUtcIso } from './time.helper';

/** From the best to the worst. */
const RISKS = [TransferRisk.NONE, TransferRisk.TIGHT, TransferRisk.MISSED];

/** Position in RISKS of a transfer with these spare seconds. */
function riskOf(spareSeconds: number, toSubway: boolean): number {
  const risk =
    spareSeconds < 0 ? 2 : spareSeconds < TIGHT_TRANSFER_SECONDS ? 1 : 0;
  // Missing a metro matters less: the next one comes soon
  return toSubway ? Math.max(0, risk - 1) : risk;
}

function levelOf(marginSeconds: number, risk: TransferRisk): ArrivalLevel {
  if (marginSeconds < 0 || risk === TransferRisk.MISSED) {
    return ArrivalLevel.LATE;
  }
  return marginSeconds < SAFE_ARRIVAL_SECONDS || risk === TransferRisk.TIGHT
    ? ArrivalLevel.AT_RISK
    : ArrivalLevel.ON_TIME;
}

/**
 * Whether a route arrives by `targetArrival`. It follows the stretches with
 * the delay each one is expected to have: live times already include it, the
 * others need their `expectedDelay`, so that has to be filled in before.
 */
export function arrivalEstimateOf(
  stretches: readonly StretchResponseDto[],
  targetArrival: Date,
): ArrivalEstimateResponseDto {
  /** When the user ends the stretches so far, in milliseconds. */
  let clock = Date.parse(stretches[0].startTime);
  let worst = 0;
  let hasRidden = false;
  for (const stretch of stretches) {
    const start = Date.parse(stretch.startTime);
    if (stretch.mode !== StretchMode.PUBLIC_TRANSPORT) {
      // The wait before a stretch, if there is one, makes up for a delay
      clock = Math.max(clock, start) + stretch.durationSeconds * 1000;
      continue;
    }
    if (hasRidden) {
      worst = Math.max(
        worst,
        riskOf((start - clock) / 1000, stretch.transitMode === TRoute.SUBWAY),
      );
    }
    const usualDelay = stretch.realtime
      ? 0
      : Math.max(0, stretch.expectedDelay?.seconds ?? 0);
    clock = Date.parse(stretch.endTime) + usualDelay * 1000;
    hasRidden = true;
  }

  const marginSeconds = Math.round((targetArrival.getTime() - clock) / 1000);
  const transferRisk = RISKS[worst];
  return {
    level: levelOf(marginSeconds, transferRisk),
    estimatedArrival: toUtcIso(new Date(clock).toISOString()),
    marginSeconds,
    transferRisk,
  };
}
