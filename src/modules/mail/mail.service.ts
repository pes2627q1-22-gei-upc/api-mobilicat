import { HttpService } from '@nestjs/axios';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isAxiosError } from 'axios';
import { firstValueFrom } from 'rxjs';
import type { EnvironmentVariables } from '../../config/env.validation';

export const RESEND_EMAILS_PATH = '/emails';

export interface Mail {
  to: string;
  subject: string;
  html: string;
  /** The same content for clients that do not show HTML. */
  text: string;
}

/**
 * Sends emails with Resend (https://resend.com), from `EMAIL_FROM`. HTTP
 * client set up in MailModule.
 */
@Injectable()
export class MailService {
  private readonly from: string;

  /** False without `RESEND_API_KEY`: nothing can be sent. */
  readonly enabled: boolean;

  constructor(
    private readonly http: HttpService,
    config: ConfigService<EnvironmentVariables, true>,
  ) {
    this.from = config.get('EMAIL_FROM', { infer: true });
    this.enabled = config.get('RESEND_API_KEY', { infer: true }) !== '';
  }

  /** Rejects if Resend does not take the email. */
  async send(mail: Mail): Promise<void> {
    try {
      await firstValueFrom(
        this.http.post(RESEND_EMAILS_PATH, { from: this.from, ...mail }),
      );
    } catch (error) {
      // Never the Axios error itself: it has the API key, the recipient and
      // the content
      throw new Error(`Resend did not take the email: ${causeOf(error)}`);
    }
  }
}

function causeOf(error: unknown): string {
  if (isAxiosError<{ name?: string }>(error) && error.response) {
    // `name` is Resend's error code (validation_error, rate_limit_exceeded...)
    const { status, data } = error.response;
    return `status ${status} (${data?.name ?? 'no error code'})`;
  }
  return error instanceof Error ? error.message : String(error);
}
