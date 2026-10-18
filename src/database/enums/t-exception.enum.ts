export enum TException {
  SERVICE_ADDED = 'SERVICE_ADDED',
  SERVICE_REMOVED = 'SERVICE_REMOVED',
}

/** GTFS `calendar_dates.txt` `exception_type` code of each value, for the importer. */
export const GTFS_EXCEPTION_TYPE: Readonly<Record<TException, number>> = {
  [TException.SERVICE_ADDED]: 1,
  [TException.SERVICE_REMOVED]: 2,
};
