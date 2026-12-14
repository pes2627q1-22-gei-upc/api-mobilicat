import { Logger } from '@nestjs/common';
import type { Messaging } from 'firebase-admin/messaging';
import type { Repository } from 'typeorm';
import { In } from 'typeorm';
import type { DeviceToken } from '../../database/entities/user/device-token.entity';
import { Language } from '../preferences/enums/language.enum';
import { PushService } from './push.service';

const MARTA = '6f1c2e3d-0000-4000-8000-000000000001';
const DATA = { type: 'TEST' };

const device = (token: string, language?: string) => ({
  token,
  user: { settings: language ? { language } : null },
});
const messageIn = (language: Language) => ({ title: language, body: 'Hola' });

describe('PushService', () => {
  const devicesRepo = { find: jest.fn(), delete: jest.fn() };
  const messaging = { sendEach: jest.fn() };
  const create = (withFirebase = true) =>
    new PushService(
      devicesRepo as unknown as Repository<DeviceToken>,
      withFirebase ? (messaging as unknown as Messaging) : null,
    );

  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    messaging.sendEach.mockImplementation((messages: unknown[]) =>
      Promise.resolve({ responses: messages.map(() => ({ success: true })) }),
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('sends to every device, in the language of its user', async () => {
    devicesRepo.find.mockResolvedValue([device('a', 'en'), device('b')]);

    await create().send([MARTA], messageIn, DATA);

    expect(messaging.sendEach).toHaveBeenCalledWith([
      { token: 'a', notification: { title: 'en', body: 'Hola' }, data: DATA },
      { token: 'b', notification: { title: 'ca', body: 'Hola' }, data: DATA },
    ]);
    expect(devicesRepo.delete).not.toHaveBeenCalled();
  });

  it('passes the options of Android', async () => {
    devicesRepo.find.mockResolvedValue([device('a')]);
    const android = { ttl: 1000 };

    await create().send([MARTA], messageIn, DATA, android);

    expect(messaging.sendEach).toHaveBeenCalledWith([
      expect.objectContaining({ token: 'a', android }),
    ]);
  });

  it('forgets only the devices without the app', async () => {
    devicesRepo.find.mockResolvedValue([
      device('ok'),
      device('gone'),
      device('busy'),
    ]);
    messaging.sendEach.mockResolvedValue({
      responses: [
        { success: true },
        { error: { code: 'messaging/registration-token-not-registered' } },
        { error: { code: 'messaging/server-unavailable' } },
      ],
    });

    await create().send([MARTA], messageIn, DATA);

    expect(devicesRepo.delete).toHaveBeenCalledWith({ token: In(['gone']) });
  });

  it('sends at most 500 per call', async () => {
    devicesRepo.find.mockResolvedValue(
      Array.from({ length: 501 }, (_, i) => device(`t${i}`)),
    );

    await create().send([MARTA], messageIn, DATA);

    expect(messaging.sendEach).toHaveBeenCalledTimes(2);
  });

  it('sends nothing without devices, users or credentials', async () => {
    devicesRepo.find.mockResolvedValue([]);

    await create().send([MARTA], messageIn, DATA);
    await create().send([], messageIn, DATA);
    await create(false).send([MARTA], messageIn, DATA);

    expect(devicesRepo.find).toHaveBeenCalledTimes(1);
    expect(messaging.sendEach).not.toHaveBeenCalled();
  });
});
