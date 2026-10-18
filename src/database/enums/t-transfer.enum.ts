export enum TTransfer {
  RECOMMENDED = 'RECOMMENDED',
  TIMED = 'TIMED',
  MIN_TIME = 'MIN_TIME',
  NOT_POSSIBLE = 'NOT_POSSIBLE',
  IN_SEAT = 'IN_SEAT',
  RE_BOARD = 'RE_BOARD',
}

/** GTFS `transfers.txt` `transfer_type` code of each value, for the importer. */
export const GTFS_TRANSFER_TYPE: Readonly<Record<TTransfer, number>> = {
  [TTransfer.RECOMMENDED]: 0,
  [TTransfer.TIMED]: 1,
  [TTransfer.MIN_TIME]: 2,
  [TTransfer.NOT_POSSIBLE]: 3,
  [TTransfer.IN_SEAT]: 4,
  [TTransfer.RE_BOARD]: 5,
};
