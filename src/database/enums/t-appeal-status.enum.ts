/** State of the request of a blocked user to be unblocked. */
export enum TAppealStatus {
  PENDING = 'PENDING',
  /** The user was unblocked. */
  ACCEPTED = 'ACCEPTED',
  REJECTED = 'REJECTED',
}
