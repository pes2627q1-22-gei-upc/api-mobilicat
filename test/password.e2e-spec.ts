import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { DataSource, In } from 'typeorm';
import { setupApp } from '../src/common/setup-app';
import { validateEnv } from '../src/config/env.validation';
import { DatabaseModule } from '../src/database/database.module';
import { User } from '../src/database/entities/user/user.entity';
import { AuthModule } from '../src/modules/auth/auth.module';
import type { AuthResponseDto } from '../src/modules/auth/dto/auth-response.dto';
import { GoogleIdTokenService } from '../src/modules/auth/google-id-token.service';
import { GeocodingModule } from '../src/modules/geocoding/geocoding.module';
import { type Mail, MailService } from '../src/modules/mail/mail.service';

// Needs the PostGIS database of DATABASE_* or .env. No email is sent and
// Google is not called: both services are replaced. Only the users created
// here are deleted.
describe('/auth/password (e2e)', () => {
  const run = randomUUID().slice(0, 8);
  const email = (label: string) => `password-${run}-${label}@example.com`;
  const emails = ['marta', 'google', 'both'].map(email);
  const sent: Mail[] = [];
  let app: INestApplication<App>;

  const post = (path: string, body: object, accessToken?: string) => {
    const call = request(app.getHttpServer()).post(path).send(body);
    return accessToken
      ? call.set('Authorization', `Bearer ${accessToken}`)
      : call;
  };
  const login = (label: string, password: string) =>
    post('/auth/login', { identifier: email(label), password });
  const google = async (label: string) => {
    const { body } = await post('/auth/google', {
      idToken: `e30.${Buffer.from(label).toString('base64url')}.e30`,
    }).expect(200);
    return body as AuthResponseDto;
  };
  const tokenOfLastMail = () =>
    new URL(/https?:\/\/\S+/.exec(sent.at(-1)!.text)![0]).searchParams.get(
      'token',
    );

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
        DatabaseModule,
        AuthModule,
        // The other module with a request limit: each keeps its own
        GeocodingModule,
      ],
    })
      .overrideProvider(MailService)
      .useValue({
        enabled: true,
        send: (mail: Mail) => {
          sent.push(mail);
          return Promise.resolve();
        },
      })
      .overrideProvider(GoogleIdTokenService)
      .useValue({
        verify: (idToken: string) => {
          const label = Buffer.from(
            idToken.split('.')[1],
            'base64url',
          ).toString();
          return Promise.resolve({
            sub: `${run}-${label}`,
            email: email(label),
          });
        },
      })
      .compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app
      ?.get(DataSource)
      .getRepository(User)
      .delete({
        email: In(emails),
      });
    await app?.close();
  });

  it('recovers a forgotten password with the link of the email', async () => {
    const { body: session } = await post('/auth/register', {
      nickname: `marta_${run}`,
      email: email('marta'),
      password: 'the old password',
    }).expect(201);
    expect(session).toMatchObject({ hasPassword: true });

    await post('/auth/password/forgot', { email: email('marta') }).expect(204);
    await post('/auth/password/forgot', { email: email('marta') }).expect(429);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe(email('marta'));
    const token = tokenOfLastMail();

    await post('/auth/password/reset', {
      token,
      password: 'the new password',
    }).expect(204);

    await login('marta', 'the old password').expect(401);
    await login('marta', 'the new password').expect(200);
    // The device signed in before is signed out, and the link spent
    await post('/auth/refresh', {
      refreshToken: (session as AuthResponseDto).refreshToken,
    }).expect(401);
    await post('/auth/password/reset', {
      token,
      password: 'yet another one',
    }).expect(401);
    await login('marta', 'the new password').expect(200);
  });

  it('answers the same for an email without an account', async () => {
    const before = sent.length;
    await post('/auth/password/forgot', { email: email('nobody') }).expect(204);
    expect(sent).toHaveLength(before);
  });

  it('leaves the request limit of /geocoding as it was', async () => {
    const { accessToken } = await google('google');
    for (let i = 0; i < 3; i++) {
      // A 400 (no text), not a 429
      await request(app.getHttpServer())
        .get('/geocoding/search')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(400);
    }
  });

  it('lets a Google account create a password, once', async () => {
    const first = await google('google');
    expect(first.hasPassword).toBe(false);

    await post(
      '/auth/password',
      { password: 'my first password' },
      first.accessToken,
    ).expect(204);
    await post(
      '/auth/password',
      { password: 'another password' },
      first.accessToken,
    ).expect(409);

    await login('google', 'my first password').expect(200);
    expect((await google('google')).hasPassword).toBe(true);
  });

  it('lets a Google account create it from the email too', async () => {
    await google('both');
    await post('/auth/password/forgot', { email: email('both') }).expect(204);

    await post('/auth/password/reset', {
      token: tokenOfLastMail(),
      password: 'from the email',
    }).expect(204);

    await login('both', 'from the email').expect(200);
    expect((await google('both')).hasPassword).toBe(true);
  });
});
