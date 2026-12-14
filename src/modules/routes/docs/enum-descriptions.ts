import { describeEnum } from '../../../common/helpers/enum-description.helper';
import { TRoute, TimePreference } from '../../../database/enums';
import { CongestionLevel } from '../../aprop/enums/congestion-level.enum';
import { AlertCause } from '../enums/alert-cause.enum';
import { AlertEffect } from '../enums/alert-effect.enum';
import { AlertSeverity } from '../enums/alert-severity.enum';
import { AllowedTransitMode } from '../enums/allowed-transit-mode.enum';
import { RoutingPreference } from '../enums/routing-preference.enum';
import { StretchMode } from '../enums/stretch-mode.enum';

// One description per enum value, for the Swagger docs of /routes. Typed as
// Record<Enum, string> so that adding a value without describing it does not
// compile.

export const TIME_PREFERENCE_DESCRIPTIONS: Record<TimePreference, string> = {
  [TimePreference.DEPART_AT]:
    'time is the earliest moment the user leaves the origin. Routes are ' +
    'the ones that get the user to the destination soonest',
  [TimePreference.ARRIVE_BY]:
    'time is the latest moment the user may arrive at the destination. ' +
    'Routes are the ones that leave as late as possible',
};

export const ROUTING_PREFERENCE_DESCRIPTIONS: Record<
  RoutingPreference,
  string
> = {
  [RoutingPreference.FASTEST]:
    'the order of `timePreference` alone: earliest arrival with ' +
    '`DEPART_AT`, latest departure with `ARRIVE_BY`',
  [RoutingPreference.FEWEST_TRANSFERS]:
    'the routes with the fewest `transfers` first, even if they arrive ' +
    'later or walk more. A route without public transport has 0',
  [RoutingPreference.LESS_WALKING]:
    'the routes with the lowest `walkDistanceMeters` first, even if they ' +
    'take longer or have more transfers',
};

export const ALLOWED_TRANSIT_MODE_DESCRIPTIONS: Record<
  AllowedTransitMode,
  string
> = {
  [AllowedTransitMode.SUBWAY]: 'Subway or metro',
  [AllowedTransitMode.BUS]: 'Bus, coach and trolleybus (`TROLLEYBUS`)',
  [AllowedTransitMode.RAIL]:
    'Commuter and intercity rail, such as Rodalies, and monorail (`MONORAIL`)',
  [AllowedTransitMode.TRAM]:
    'Tram, light rail and street-level cable car (`CABLE_TRAM`)',
  [AllowedTransitMode.FUNICULAR]:
    'Funicular, and gondola or aerial tramway (`AERIAL_LIFT`)',
  [AllowedTransitMode.FERRY]: 'Ferry or boat',
};

export const STRETCH_MODE_DESCRIPTIONS: Record<StretchMode, string> = {
  [StretchMode.WALK]: 'On foot',
  [StretchMode.BIKE]:
    "On the user's own bike, door to door: the route is a single `BIKE` " +
    'stretch from the origin to the destination. It is offered as a route ' +
    'of its own, alongside the others, and never combined with public ' +
    'transport',
  [StretchMode.BIKE_SHARE]:
    'On a shared bike picked up and returned at docking stations ' +
    '(Bicing, Ambici), with walking to and from the stations. Routes are ' +
    'only suggested when a bike is available at the pickup station and a ' +
    'free dock at the drop-off, according to the live station feed. The ' +
    'response has no availability numbers',
  [StretchMode.CAR]:
    'By car, door to door: the route is a single `CAR` stretch from the ' +
    'origin to the destination. It is offered as a route of its own, ' +
    'alongside the others, and never combined with public transport',
  [StretchMode.PUBLIC_TRANSPORT]:
    'On a vehicle of a public transport line (see transitMode)',
};

export const TRANSIT_MODE_DESCRIPTIONS: Record<TRoute, string> = {
  [TRoute.TRAM]: 'Tram or light rail (GTFS route_type 0)',
  [TRoute.SUBWAY]: 'Subway or metro (GTFS route_type 1)',
  [TRoute.RAIL]: 'Intercity or commuter rail, such as Rodalies (GTFS 2)',
  [TRoute.BUS]: 'Bus (GTFS route_type 3)',
  [TRoute.FERRY]: 'Ferry or boat (GTFS route_type 4)',
  [TRoute.CABLE_TRAM]: 'Street-level cable car (GTFS route_type 5)',
  [TRoute.AERIAL_LIFT]: 'Gondola or aerial tramway (GTFS route_type 6)',
  [TRoute.FUNICULAR]: 'Funicular, a rail on a steep slope (GTFS route_type 7)',
  [TRoute.TROLLEYBUS]: 'Trolleybus, a bus on overhead wires (GTFS 11)',
  [TRoute.MONORAIL]: 'Monorail, a rail on a single track (GTFS route_type 12)',
};

export const ALERT_EFFECT_DESCRIPTIONS: Record<AlertEffect, string> = {
  [AlertEffect.NO_SERVICE]: 'The service does not run',
  [AlertEffect.REDUCED_SERVICE]: 'Fewer vehicles than usual',
  [AlertEffect.SIGNIFICANT_DELAYS]:
    'Large delays. Small delays are not reported as alerts',
  [AlertEffect.DETOUR]: 'The vehicles follow a different path',
  [AlertEffect.ADDITIONAL_SERVICE]: 'Extra vehicles on top of the usual ones',
  [AlertEffect.MODIFIED_SERVICE]:
    'The service changes in a way not covered by the other effects',
  [AlertEffect.OTHER_EFFECT]: 'An effect not covered by any other value',
  [AlertEffect.UNKNOWN_EFFECT]: 'The operator did not say what the effect is',
  [AlertEffect.STOP_MOVED]: 'A stop is temporarily in another place',
  [AlertEffect.NO_EFFECT]:
    'The alert does not change the service, for information only',
  [AlertEffect.ACCESSIBILITY_ISSUE]:
    'Something is not accessible, such as a broken lift',
};

export const ALERT_CAUSE_DESCRIPTIONS: Record<AlertCause, string> = {
  [AlertCause.UNKNOWN_CAUSE]: 'The operator did not say what the cause is',
  [AlertCause.OTHER_CAUSE]: 'A cause not covered by any other value',
  [AlertCause.TECHNICAL_PROBLEM]: 'A fault in a vehicle, track or system',
  [AlertCause.STRIKE]: 'A strike of the operator staff',
  [AlertCause.DEMONSTRATION]: 'A demonstration that blocks the service',
  [AlertCause.ACCIDENT]: 'An accident',
  [AlertCause.HOLIDAY]: 'A holiday that changes the service',
  [AlertCause.WEATHER]: 'Bad weather',
  [AlertCause.MAINTENANCE]: 'Maintenance work on vehicles or infrastructure',
  [AlertCause.CONSTRUCTION]: 'Construction work near the line',
  [AlertCause.POLICE_ACTIVITY]: 'Police activity',
  [AlertCause.MEDICAL_EMERGENCY]: 'A medical emergency',
};

export const ALERT_SEVERITY_DESCRIPTIONS: Record<AlertSeverity, string> = {
  [AlertSeverity.UNKNOWN_SEVERITY]:
    'The operator did not say how severe it is. Most operators never do',
  [AlertSeverity.INFO]: 'Informative, the trip is not affected',
  [AlertSeverity.WARNING]: 'The trip may be affected, such as with delays',
  [AlertSeverity.SEVERE]: 'The trip is likely not possible as planned',
};

export const TIME_PREFERENCE_DOC = describeEnum(
  'How `time` is read.',
  TIME_PREFERENCE_DESCRIPTIONS,
);
export const STRETCH_MODE_DOC = describeEnum(
  'Means of transport of the stretch.',
  STRETCH_MODE_DESCRIPTIONS,
);
export const TRANSIT_MODE_DOC = describeEnum(
  'Kind of vehicle of the line.',
  TRANSIT_MODE_DESCRIPTIONS,
);
export const ALERT_EFFECT_DOC = describeEnum(
  'What the alert does to the service.',
  ALERT_EFFECT_DESCRIPTIONS,
);
export const ALERT_CAUSE_DOC = describeEnum(
  'Why the alert exists.',
  ALERT_CAUSE_DESCRIPTIONS,
);
export const ALERT_SEVERITY_DOC = describeEnum(
  'How much the alert matters for this trip.',
  ALERT_SEVERITY_DESCRIPTIONS,
);

export const CONGESTION_LEVEL_DESCRIPTIONS: Record<CongestionLevel, string> = {
  [CongestionLevel.LOW]: '`factor` below 0.4: little or no crowd expected',
  [CongestionLevel.MEDIUM]:
    '`factor` from 0.4 to below 0.7: some crowd expected',
  [CongestionLevel.HIGH]: '`factor` of 0.7 or more: a big crowd expected',
};
