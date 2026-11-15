import { NICKNAME_PATTERN } from '../dto/register.dto';
import { nicknameFromEmail } from './nickname.helper';

describe('nicknameFromEmail', () => {
  it('takes the local part of the email', () => {
    expect(nicknameFromEmail('marta.vila@gmail.com')).toBe('marta.vila');
  });

  it('drops the characters a nickname does not allow', () => {
    expect(nicknameFromEmail('marta-vila+app@gmail.com')).toBe('martavilaapp');
  });

  it('cuts it to 26 characters, leaving room for 4 digits', () => {
    expect(nicknameFromEmail(`${'a'.repeat(40)}@gmail.com`)).toBe(
      'a'.repeat(26),
    );
  });

  it.each([
    ['ab@gmail.com', 'user_ab'],
    ['ñ@gmail.com', 'user'],
  ])('prefixes a too short one with user: %s', (email, nickname) => {
    expect(nicknameFromEmail(email)).toBe(nickname);
  });

  it.each([
    'marta.vila@gmail.com',
    'a@b.cat',
    `${'x'.repeat(40)}@gmail.com`,
    'ñ@gmail.com',
  ])('is a valid nickname, with or without 4 digits: %s', (email) => {
    const nickname = nicknameFromEmail(email);

    expect(nickname).toMatch(NICKNAME_PATTERN);
    expect(`${nickname}1234`).toMatch(NICKNAME_PATTERN);
  });
});
