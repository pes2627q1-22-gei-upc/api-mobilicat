import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from '../../config/env.validation';
import { MailService } from './mail.service';

const RESEND_URL = 'https://api.resend.com';
const RESEND_TIMEOUT_MS = 10_000;

/** Outgoing email. Import it to inject MailService. */
@Module({
  imports: [
    HttpModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvironmentVariables, true>) => ({
        baseURL: RESEND_URL,
        timeout: RESEND_TIMEOUT_MS,
        headers: {
          // Resend refuses requests without a User-Agent
          'User-Agent': 'mobilicat-api',
          Authorization: `Bearer ${config.get('RESEND_API_KEY', { infer: true })}`,
        },
      }),
    }),
  ],
  providers: [MailService],
  exports: [MailService],
})
export class MailModule {}
