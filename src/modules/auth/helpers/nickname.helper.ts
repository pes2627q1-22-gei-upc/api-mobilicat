// Room for the 4 digits AuthService adds when the nickname is taken
const MAX_LENGTH = 26;
const MIN_LENGTH = 3;

/**
 * A nickname for a new Google user: the local part of their email, with only
 * the characters NICKNAME_PATTERN allows, cut to 26. Prefixed with `user`
 * when too short (`user_ab`, or `user` for nothing left).
 */
export function nicknameFromEmail(email: string): string {
  const local = email
    .split('@')[0]
    .replace(/[^A-Za-z0-9_.]/g, '')
    .slice(0, MAX_LENGTH);
  return local.length >= MIN_LENGTH
    ? local
    : ['user', local].filter(Boolean).join('_');
}
