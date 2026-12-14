/** Whether the user gets there by the time they asked for. */
export enum ArrivalLevel {
  ON_TIME = 'ON_TIME',
  AT_RISK = 'AT_RISK',
  LATE = 'LATE',
}

/** How likely it is to miss a vehicle at the transfers of a route. */
export enum TransferRisk {
  NONE = 'NONE',
  TIGHT = 'TIGHT',
  MISSED = 'MISSED',
}
