/** Fixed data of every rental station, for the bike sharing sync. */
export const RENTAL_STATIONS_QUERY = `{
  vehicleRentalStations {
    stationId name lat lon capacity
    rentalNetwork { networkId url }
  }
}`;

/** Live status of the given rental stations, or of all of them (null ids). */
export const RENTAL_STATION_STATUSES_QUERY = `
  query RentalStationStatuses($ids: [String]) {
    vehicleRentalStations(ids: $ids) {
      stationId
      operative
      realtime
      allowPickup
      allowDropoff
      rentalUris { android ios web }
      availableVehicles { total byType { ...TypeCount } }
      availableSpaces { total byType { ...TypeCount } }
    }
  }

  fragment TypeCount on RentalVehicleTypeCount {
    count
    vehicleType { formFactor propulsionType }
  }
`;
