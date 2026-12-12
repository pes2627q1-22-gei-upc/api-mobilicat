/** What an account can do. Every account starts as a USER. */
export enum TRole {
  USER = 'USER',
  /** Uses the administration panel: the /admin routes. */
  ADMIN = 'ADMIN',
}
