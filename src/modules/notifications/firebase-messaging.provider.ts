import type { FactoryProvider } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getMessaging, type Messaging } from 'firebase-admin/messaging';
import type { EnvironmentVariables } from '../../config/env.validation';
import { parseServiceAccount } from '../../config/firebase-service-account';

export const FIREBASE_MESSAGING = Symbol('FIREBASE_MESSAGING');

/** Firebase Cloud Messaging, or null without credentials: push is off. */
export const firebaseMessagingProvider: FactoryProvider<Messaging | null> = {
  provide: FIREBASE_MESSAGING,
  inject: [ConfigService],
  useFactory: (config: ConfigService<EnvironmentVariables, true>) => {
    const encoded = config.get('FIREBASE_SERVICE_ACCOUNT_BASE64', {
      infer: true,
    });
    if (!encoded) {
      return null;
    }
    // Firebase keeps one default app per process
    const app =
      getApps()[0] ??
      initializeApp({ credential: cert(parseServiceAccount(encoded)) });
    return getMessaging(app);
  },
};
