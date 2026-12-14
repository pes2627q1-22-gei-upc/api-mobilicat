import { Language } from '../../preferences/enums/language.enum';
import type { Mail } from '../../mail/mail.service';

interface Texts {
  subject: string;
  title: string;
  intro: string;
  button: string;
  expiry: string;
  /** Before the link itself, for when the button does not work. */
  fallback: string;
  ignore: string;
}

const TEXTS: Record<Language, Texts> = {
  [Language.CA]: {
    subject: 'Canvia la teva contrasenya de MobiliCat',
    title: 'Canvia la teva contrasenya',
    intro:
      'Hem rebut una petició per posar una contrasenya nova al teu compte de MobiliCat.',
    button: 'Triar una contrasenya nova',
    expiry: 'L’enllaç caduca d’aquí a 1 hora i només serveix una vegada.',
    fallback: 'Si el botó no funciona, obre aquest enllaç:',
    ignore:
      'Si no ho has demanat tu, ignora aquest correu: la teva contrasenya no canviarà.',
  },
  [Language.ES]: {
    subject: 'Cambia tu contraseña de MobiliCat',
    title: 'Cambia tu contraseña',
    intro:
      'Hemos recibido una petición para poner una contraseña nueva en tu cuenta de MobiliCat.',
    button: 'Elegir una contraseña nueva',
    expiry: 'El enlace caduca dentro de 1 hora y solo sirve una vez.',
    fallback: 'Si el botón no funciona, abre este enlace:',
    ignore:
      'Si no lo has pedido tú, ignora este correo: tu contraseña no cambiará.',
  },
  [Language.EN]: {
    subject: 'Change your MobiliCat password',
    title: 'Change your password',
    intro:
      'We received a request to set a new password for your MobiliCat account.',
    button: 'Choose a new password',
    expiry: 'The link expires in 1 hour and works only once.',
    fallback: 'If the button doesn’t work, open this link:',
    ignore:
      'If you didn’t ask for this, ignore this email: your password won’t change.',
  },
};

/**
 * The email with the link to set a new password. It has nothing written by
 * the user (a name could carry someone else's link or message): registering
 * does not verify the email, so it may reach a person who never signed up.
 */
export function passwordResetMail(
  to: string,
  link: string,
  language: Language,
): Mail {
  const t = TEXTS[language];
  return {
    to,
    subject: t.subject,
    text: [t.intro, link, t.expiry, t.ignore].join('\n\n'),
    html: `<!DOCTYPE html>
<html lang="${language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${t.subject}</title>
</head>
<body style="margin:0;padding:24px 12px;background:#f8f9fa;font-family:Roboto,Helvetica,Arial,sans-serif;color:#161824">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border:1px solid #e2e4eb;border-radius:16px">
<tr><td style="padding:32px 28px;font-size:15px;line-height:1.5">
<p style="margin:0 0 24px;font-size:16px;font-weight:bold;color:#243054">MobiliCat</p>
<h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;color:#243054">${t.title}</h1>
<p style="margin:0 0 24px">${t.intro}</p>
<p style="margin:0 0 24px"><a href="${link}" style="display:inline-block;padding:14px 24px;border-radius:28px;background:#243054;color:#ffffff;font-weight:bold;text-decoration:none">${t.button}</a></p>
<p style="margin:0 0 24px">${t.expiry}</p>
<p style="margin:0 0 24px;font-size:13px;color:#6c6c80">${t.fallback}<br><a href="${link}" style="color:#243054;word-break:break-all">${link}</a></p>
<p style="margin:0;font-size:13px;color:#6c6c80">${t.ignore}</p>
</td></tr></table>
</td></tr></table>
</body>
</html>`,
  };
}
