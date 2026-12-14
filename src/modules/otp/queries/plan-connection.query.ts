// Trip planning, checked against OTP 2.11. intermediatePlaces and the alert
// *Translations fields are deprecated but have no replacement yet:
// Leg.stopCalls has no stop_sequence, and only the translations say whether
// the operator sent a header or a description and in which language.
export const PLAN_CONNECTION_QUERY = `
  query PlanConnection(
    $origin: PlanLabeledLocationInput!
    $destination: PlanLabeledLocationInput!
    $dateTime: PlanDateTimeInput!
    $modes: PlanModesInput!
    $preferences: PlanPreferencesInput
    $first: Int!
  ) {
    planConnection(
      origin: $origin
      destination: $destination
      dateTime: $dateTime
      modes: $modes
      preferences: $preferences
      first: $first
    ) {
      edges {
        node {
          legs {
            mode transitLeg rentedBike distance headsign serviceDate
            start { scheduledTime estimated { time } }
            end { scheduledTime estimated { time } }
            from { ...PlaceFields }
            to { ...PlaceFields }
            legGeometry { points }
            agency { gtfsId name }
            route { gtfsId shortName longName mode color textColor }
            trip { gtfsId }
            intermediatePlaces { ...PlaceFields }
            alerts { ...AlertFields }
          }
        }
      }
    }
  }

  fragment PlaceFields on Place {
    name lat lon
    stop { gtfsId }
    stopPosition { ... on PositionAtStop { position } }
    vehicleRentalStation { stationId }
  }

  fragment AlertFields on Alert {
    id alertEffect alertCause alertSeverityLevel
    alertHeaderText alertDescriptionText alertUrl
    activityPeriods { start end }
    alertHeaderTextTranslations { language text }
    alertDescriptionTextTranslations { language text }
    entities {
      __typename
      ... on Route { gtfsId }
      ... on Stop { gtfsId }
      ... on StopOnRoute { stop { gtfsId } route { gtfsId } }
      ... on StopOnTrip { stop { gtfsId } }
      ... on Pattern { route { gtfsId } }
    }
  }
`;
