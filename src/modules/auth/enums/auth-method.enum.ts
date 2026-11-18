/**
 * How a user proved who they are, recorded on each sign-in. Every method ends
 * in AuthService.signIn(), so another external provider is a new value here,
 * one in TIdentityProvider, and a route that verifies its token and finds or
 * creates its user (see AuthService.loginWithGoogle()).
 */
export enum AuthMethod {
  PASSWORD = 'password',
  GOOGLE = 'google',
}
