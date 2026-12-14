import {
  AuthenticationModule,
  AuthenticationRegistry,
  JwtBearerProvider,
  type JwtClaims,
  TokenService,
} from '@nestjs/authentication';
import {
  type INestApplication,
  Injectable,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import type { User } from '../../database/entities/user/user.entity';
import { AllowedTransitMode } from '../routes/enums/allowed-transit-mode.enum';
import { RoutingPreference } from '../routes/enums/routing-preference.enum';
import { Language } from './enums/language.enum';
import { PreferencesController } from './preferences.controller';
import { PreferencesService } from './preferences.service';

const marta = {
  userId: '6f1c2e3d-0000-4000-8000-000000000001',
  nickname: 'marta.vila',
} as User;

const preferences = {
  language: Language.CA,
  vibrateOnArrival: false,
  notifyIncidents: true,
  notifyDeparture: true,
  departureNotice: 10,
  recommendationsEnabled: true,
  walkingSpeed: 1.4,
  bikingSpeed: 4.5,
  routingPreference: RoutingPreference.LESS_WALKING,
  transitModes: [AllowedTransitMode.BUS, AllowedTransitMode.TRAM],
  wheelchair: true,
  useOwnBike: false,
  useBikeShare: true,
};

@Injectable()
class TestJwtAuth extends JwtBearerProvider<User> {
  constructor(registry: AuthenticationRegistry) {
    super();
    registry.registerProvider(this);
  }

  protected validate({ sub }: JwtClaims): User | null {
    return sub === marta.userId ? marta : null;
  }
}

describe('PreferencesController', () => {
  let app: INestApplication<App>;
  let token: string;
  const service = { get: jest.fn(), update: jest.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        AuthenticationModule.forRoot({
          globalGuard: false,
          accessToken: { key: 'test-secret-of-at-least-32-characters' },
          refreshToken: false,
        }),
      ],
      controllers: [PreferencesController],
      providers: [
        TestJwtAuth,
        { provide: PreferencesService, useValue: service },
      ],
    }).compile();

    app = moduleRef.createNestApplication({ logger: false });
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();
    token = (await app.get(TokenService).issue(marta.userId)).accessToken;
  });

  beforeEach(() => {
    jest.resetAllMocks();
  });

  afterAll(async () => {
    await app?.close();
  });

  const http = () => request(app.getHttpServer());
  const auth = () => ({ Authorization: `Bearer ${token}` });

  it.each([['get'], ['patch']] as const)(
    'answers 401 to %s without a token',
    async (method) => {
      await http()[method]('/me/preferences').expect(401);
      expect(service.get).not.toHaveBeenCalled();
      expect(service.update).not.toHaveBeenCalled();
    },
  );

  it('returns the preferences of the caller', async () => {
    service.get.mockResolvedValue(preferences);

    await http().get('/me/preferences').set(auth()).expect(200, preferences);
    expect(service.get).toHaveBeenCalledWith(marta.userId);
  });

  it('updates the preferences of the caller', async () => {
    service.update.mockResolvedValue({ ...preferences, language: Language.EN });

    await http()
      .patch('/me/preferences')
      .set(auth())
      .send({ language: 'en', walkingSpeed: 1.2 })
      .expect(200, { ...preferences, language: Language.EN });
    expect(service.update).toHaveBeenCalledWith(marta.userId, {
      language: Language.EN,
      walkingSpeed: 1.2,
    });
  });

  it('drops fields that are not preferences', async () => {
    service.update.mockResolvedValue(preferences);

    await http()
      .patch('/me/preferences')
      .set(auth())
      .send({ notifyIncidents: false, isPremium: true })
      .expect(200);
    expect(service.update).toHaveBeenCalledWith(marta.userId, {
      notifyIncidents: false,
    });
  });

  it('updates the route preferences of the caller', async () => {
    service.update.mockResolvedValue(preferences);
    const body = {
      routingPreference: 'LESS_WALKING',
      transitModes: ['BUS', 'TRAM'],
      wheelchair: true,
      useOwnBike: false,
      useBikeShare: true,
    };

    await http().patch('/me/preferences').set(auth()).send(body).expect(200);
    expect(service.update).toHaveBeenCalledWith(marta.userId, body);
  });

  it('answers 400 to an invalid body', async () => {
    await http()
      .patch('/me/preferences')
      .set(auth())
      .send({ language: 'fr', departureNotice: -1 })
      .expect(400);
    expect(service.update).not.toHaveBeenCalled();
  });
});
