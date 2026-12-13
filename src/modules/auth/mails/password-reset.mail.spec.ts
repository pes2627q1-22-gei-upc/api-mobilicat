import { Language } from '../../preferences/enums/language.enum';
import { passwordResetMail } from './password-reset.mail';

const LINK = 'https://mobili.cat/reset-password?token=abc.123.def';

describe('passwordResetMail', () => {
  it.each([
    [Language.CA, 'Canvia la teva contrasenya de MobiliCat'],
    [Language.ES, 'Cambia tu contraseña de MobiliCat'],
    [Language.EN, 'Change your MobiliCat password'],
  ])('writes the email in %s with the link', (language, subject) => {
    const mail = passwordResetMail('marta@example.com', LINK, language);

    expect(mail.to).toBe('marta@example.com');
    expect(mail.subject).toBe(subject);
    expect(mail.text).toContain(LINK);
    expect(mail.html).toContain(`href="${LINK}"`);
    expect(mail.html).toContain(`<html lang="${language}">`);
    // Without it, some clients break the accents
    expect(mail.html).toContain('<meta charset="utf-8">');
  });
});
