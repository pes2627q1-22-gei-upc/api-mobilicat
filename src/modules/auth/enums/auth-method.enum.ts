/**
 * How a user proved who they are, recorded on each sign-in. Every method ends
 * in AuthService.signIn(), so an external provider (Google) is a new value
 * here plus the route that finds or creates its user.
 */
export enum AuthMethod {
  PASSWORD = 'password',
}
