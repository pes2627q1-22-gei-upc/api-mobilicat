// Itineraries of the GTFS GraphQL planConnection query, as PLAN_CONNECTION_QUERY
// asks for them (OTP 2.11). Times are OffsetDateTime strings with the offset
// of the feed, e.g. `2026-11-19T16:23:19+01:00`.

/** A point of the query, in decimal degrees. */
export interface OtpCoordinate {
  lat: number;
  lon: number;
}

/** OTP PlanDirectMode, PlanAccessMode and PlanEgressMode values we use. */
export type OtpStreetMode = 'WALK' | 'BICYCLE' | 'BICYCLE_RENTAL' | 'CAR';

/** OTP TransitMode values with a route type of ours (ROUTE_TYPE_BY_MODE). */
export type OtpTransitMode =
  | 'BUS'
  | 'CABLE_CAR'
  | 'COACH'
  | 'FERRY'
  | 'FUNICULAR'
  | 'GONDOLA'
  | 'MONORAIL'
  | 'RAIL'
  | 'SUBWAY'
  | 'TRAM'
  | 'TROLLEYBUS';

/** PlanModesInput. Fields left out keep the OTP defaults. */
export interface OtpPlanModes {
  directOnly?: boolean;
  transitOnly?: boolean;
  direct?: OtpStreetMode[];
  transit?: {
    access?: OtpStreetMode[];
    egress?: OtpStreetMode[];
    transfer?: 'WALK'[];
    /** The only transit modes allowed. Every mode if left out. */
    transit?: { mode: OtpTransitMode }[];
  };
}

/** PlanPreferencesInput. Fields left out keep the OTP defaults. */
export interface OtpPlanPreferences {
  street?: {
    /** How bad walking is compared to riding for the same time. */
    walk: { reluctance: number };
  };
  transit?: {
    /** Cost added per transfer, in seconds of riding. */
    transfer: { cost: number };
  };
  accessibility?: { wheelchair: { enabled: boolean } };
}

/** One planConnection search. */
export interface OtpPlanRequest {
  origin: OtpCoordinate;
  destination: OtpCoordinate;
  /** One of the two, OffsetDateTime with an offset (`...Z` is fine). */
  dateTime: { earliestDeparture: string } | { latestArrival: string };
  modes: OtpPlanModes;
  preferences?: OtpPlanPreferences;
  /** Most itineraries to return. */
  first: number;
}

export interface OtpLegTime {
  scheduledTime: string;
  /** Only when OTP has a live prediction for this time. */
  estimated: { time: string } | null;
}

export interface OtpPlace {
  /** Stop or station name; `Origin`/`Destination` for the requested points. */
  name: string | null;
  lat: number;
  lon: number;
  stop: { gtfsId: string } | null;
  /** GTFS `stop_sequence` of the call, only on transit legs. */
  stopPosition: { position?: number | null } | null;
  /** `network:station_id`, e.g. `bicing:62`. */
  vehicleRentalStation: { stationId: string | null } | null;
}

export interface OtpTranslatedString {
  language: string | null;
  text: string | null;
}

/** AlertEntity union, only the members that name a route or a stop. */
export type OtpAlertEntity =
  | { __typename: 'Route'; gtfsId: string }
  | { __typename: 'Stop'; gtfsId: string }
  | {
      __typename: 'StopOnRoute';
      stop: { gtfsId: string };
      route: { gtfsId: string };
    }
  | { __typename: 'StopOnTrip'; stop: { gtfsId: string } }
  | { __typename: 'Pattern'; route: { gtfsId: string } }
  | { __typename: 'Agency' | 'Trip' | 'RouteType' | 'Unknown' };

export interface OtpAlert {
  /** Relay id: base64 of `Alert:<feed>:<entity id>`. */
  id: string;
  alertEffect: string | null;
  alertCause: string | null;
  alertSeverityLevel: string | null;
  /** OTP falls back to the description when there is no header. */
  alertHeaderText: string | null;
  /** OTP falls back to the header when there is no description. */
  alertDescriptionText: string | null;
  alertUrl: string | null;
  activityPeriods: { start: string | null; end: string | null }[];
  /** What the operator really sent, with its language tags. */
  alertHeaderTextTranslations: OtpTranslatedString[];
  alertDescriptionTextTranslations: OtpTranslatedString[];
  entities: (OtpAlertEntity | null)[] | null;
}

export interface OtpLeg {
  /** OTP Mode: WALK, BICYCLE, CAR or a transit mode (BUS, SUBWAY...). */
  mode: string;
  transitLeg: boolean | null;
  /** True on the leg ridden on a shared bike. */
  rentedBike: boolean | null;
  distance: number | null;
  /** Stop headsign at boarding, else trip headsign. */
  headsign: string | null;
  /** YYYY-MM-DD, transit legs only. */
  serviceDate: string | null;
  start: OtpLegTime;
  end: OtpLegTime;
  from: OtpPlace;
  to: OtpPlace;
  /** Google encoded polyline, precision 5. */
  legGeometry: { points: string | null } | null;
  agency: { gtfsId: string; name: string } | null;
  route: {
    gtfsId: string;
    shortName: string | null;
    longName: string | null;
    mode: string | null;
    /** Hex RRGGBB without `#`. */
    color: string | null;
    textColor: string | null;
  } | null;
  trip: { gtfsId: string } | null;
  /** Stops between boarding and alighting, both excluded. */
  intermediatePlaces: OtpPlace[] | null;
  alerts: (OtpAlert | null)[] | null;
}

export interface OtpItinerary {
  legs: (OtpLeg | null)[];
}

export interface PlanConnectionQueryResult {
  planConnection: {
    edges: ({ node: OtpItinerary } | null)[] | null;
  } | null;
}
