export const AGENCY_ROUTES_QUERY = `
  query AgencyRoutes($id: String!) {
    agency(id: $id) {
      routes {
        gtfsId shortName longName mode color textColor desc
        stops { gtfsId code name desc lat lon wheelchairBoarding }
      }
    }
  }
`;
