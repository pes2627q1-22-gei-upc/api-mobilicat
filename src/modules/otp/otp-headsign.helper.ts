/** What OTP says about where a call goes. */
interface CallWithHeadsign {
  headsign: string | null;
  trip: { tripHeadsign: string | null };
}

/** The stops of a pattern, in order: the last one is where it ends. */
interface PatternWithStops {
  stops?: { name: string }[] | null;
}

/**
 * Where a call of stoptimesForPatterns goes: its stop_headsign, else its
 * trip_headsign, else the last stop of its pattern. Many feeds (the
 * Generalitat's interurban buses, Rodalies) fill in neither headsign.
 */
export function headsignOf(
  stoptime: CallWithHeadsign,
  pattern: PatternWithStops,
): string | null {
  return (
    nonBlank(stoptime.headsign) ??
    nonBlank(stoptime.trip.tripHeadsign) ??
    nonBlank(pattern.stops?.at(-1)?.name) ??
    null
  );
}

function nonBlank(text: string | null | undefined): string | undefined {
  return text?.trim() || undefined;
}
