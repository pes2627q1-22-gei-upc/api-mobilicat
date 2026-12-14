import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { AxiosError, type AxiosResponse } from 'axios';
import { of, throwError } from 'rxjs';
import type { EnvironmentVariables } from '../../config/env.validation';
import { MailService, RESEND_EMAILS_PATH } from './mail.service';

const mail = {
  to: 'marta@example.com',
  subject: 'Hola',
  html: '<p>Hola</p>',
  text: 'Hola',
};

describe('MailService', () => {
  const http = { post: jest.fn() };

  const build = (apiKey = 're_test') =>
    new MailService(
      http as unknown as HttpService,
      new ConfigService<EnvironmentVariables, true>({
        RESEND_API_KEY: apiKey,
        EMAIL_FROM: 'MobiliCat <no-reply@mobili.cat>',
      }),
    );

  beforeEach(() => jest.resetAllMocks());

  it('is only enabled with an API key', () => {
    expect(build().enabled).toBe(true);
    expect(build('').enabled).toBe(false);
  });

  it('sends the email from EMAIL_FROM', async () => {
    http.post.mockReturnValue(of({ data: { id: '1' } }));

    await build().send(mail);

    expect(http.post).toHaveBeenCalledWith(RESEND_EMAILS_PATH, {
      from: 'MobiliCat <no-reply@mobili.cat>',
      ...mail,
    });
  });

  it('rejects with the error code of Resend, without personal data', async () => {
    http.post.mockReturnValue(
      throwError(
        () =>
          new AxiosError('failed', undefined, undefined, undefined, {
            status: 403,
            data: { name: 'validation_error', message: 'marta@example.com' },
          } as AxiosResponse),
      ),
    );

    await expect(build().send(mail)).rejects.toThrow(
      new Error('Resend did not take the email: status 403 (validation_error)'),
    );
  });

  it('rejects when Resend cannot be reached', async () => {
    http.post.mockReturnValue(throwError(() => new AxiosError('timeout')));

    await expect(build().send(mail)).rejects.toThrow(
      new Error('Resend did not take the email: timeout'),
    );
  });
});
