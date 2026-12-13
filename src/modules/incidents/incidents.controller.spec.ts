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
import { AccountBlockedException } from '../moderation/account-blocked.exception';
import { BlocksService } from '../moderation/blocks.service';
import { IncidentVotesService } from './incident-votes.service';
import { IncidentsController } from './incidents.controller';
import { IncidentsService } from './incidents.service';

const marta = {
  userId: '6f1c2e3d-0000-4000-8000-000000000001',
  nickname: 'marta.vila',
} as User;
const LINE = 'a1b2c3d4-0000-4000-8000-000000000001';
const INCIDENT = 'c3d4e5f6-0000-4000-8000-000000000003';

// Same verification as JwtAuthProvider, with the user in memory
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

describe('IncidentsController', () => {
  let app: INestApplication<App>;
  let token: string;
  const service = {
    findAll: jest.fn(),
    findMine: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    close: jest.fn(),
  };
  const votesService = { vote: jest.fn(), remove: jest.fn() };

  const blocks = { assertNotBlocked: jest.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        AuthenticationModule.forRoot({
          globalGuard: false,
          accessToken: { key: 'test-secret-of-at-least-32-characters' },
          refreshToken: false,
        }),
      ],
      controllers: [IncidentsController],
      providers: [
        TestJwtAuth,
        { provide: IncidentsService, useValue: service },
        { provide: IncidentVotesService, useValue: votesService },
        { provide: BlocksService, useValue: blocks },
      ],
    }).compile();

    app = moduleRef.createNestApplication({ logger: false });
    // The same pipe as setup-app.ts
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

  describe('public reads', () => {
    it('lists incidents without a token', async () => {
      service.findAll.mockResolvedValue([]);

      await http().get('/incidents').expect(200, []);
      expect(service.findAll).toHaveBeenCalledWith({}, null);
    });

    it('passes the caller when there is a token', async () => {
      service.findAll.mockResolvedValue([]);

      await http()
        .get(`/incidents?routeId=${LINE}&status=SCHEDULED`)
        .set(auth())
        .expect(200);
      expect(service.findAll).toHaveBeenCalledWith(
        { routeId: LINE, status: 'SCHEDULED' },
        marta.userId,
      );
    });

    it('answers 400 to an invalid filter', async () => {
      await http().get('/incidents?status=DONE').expect(400);
      expect(service.findAll).not.toHaveBeenCalled();
    });

    it('answers 401 to an invalid token, even on a public route', async () => {
      await http()
        .get('/incidents')
        .set({ Authorization: 'Bearer nope' })
        .expect(401);
    });

    it('returns one incident, lowercasing its id', async () => {
      service.findOne.mockResolvedValue({ incidentId: INCIDENT });

      await http().get(`/incidents/${INCIDENT.toUpperCase()}`).expect(200);
      expect(service.findOne).toHaveBeenCalledWith(INCIDENT, null);
    });

    it('answers 400 to an id that is not a UUID', async () => {
      await http().get('/incidents/42').expect(400);
      expect(service.findOne).not.toHaveBeenCalled();
    });
  });

  it.each([
    ['get', '/me/incidents', 'findMine'],
    ['post', '/incidents', 'create'],
    ['patch', `/incidents/${INCIDENT}`, 'update'],
    ['delete', `/incidents/${INCIDENT}`, 'close'],
  ] as const)(
    'answers 401 to %s %s without a token',
    async (method, path, handler) => {
      await http()[method](path).expect(401);
      expect(service[handler]).not.toHaveBeenCalled();
    },
  );

  it('lists the incidents of the caller', async () => {
    service.findMine.mockResolvedValue([]);

    await http().get('/me/incidents').set(auth()).expect(200, []);
    expect(service.findMine).toHaveBeenCalledWith(marta.userId);
  });

  it('reports an incident as the caller', async () => {
    const body = { type: 'DELAY', description: 'Retraso', routeId: LINE };
    service.create.mockResolvedValue({ incidentId: INCIDENT });

    await http().post('/incidents').set(auth()).send(body).expect(201);
    expect(service.create).toHaveBeenCalledWith(marta.userId, body);
  });

  it('answers 400 to an incident without line or stop', async () => {
    await http()
      .post('/incidents')
      .set(auth())
      .send({ type: 'DELAY', description: 'Retraso' })
      .expect(400);
    expect(service.create).not.toHaveBeenCalled();
  });

  it('edits an incident of the caller', async () => {
    service.update.mockResolvedValue({ incidentId: INCIDENT });

    await http()
      .patch(`/incidents/${INCIDENT}`)
      .set(auth())
      .send({ description: 'Retraso largo' })
      .expect(200);
    expect(service.update).toHaveBeenCalledWith(marta.userId, INCIDENT, {
      description: 'Retraso largo',
    });
  });

  it('closes an incident of the caller', async () => {
    await http().delete(`/incidents/${INCIDENT}`).set(auth()).expect(204);
    expect(service.close).toHaveBeenCalledWith(marta.userId, INCIDENT);
  });

  describe('votes', () => {
    const path = `/incidents/${INCIDENT}/vote`;

    it.each(['put', 'delete'] as const)(
      'answers 401 to %s without a token',
      async (method) => {
        await http()[method](path).expect(401);
        expect(votesService.vote).not.toHaveBeenCalled();
        expect(votesService.remove).not.toHaveBeenCalled();
      },
    );

    it('votes as the caller', async () => {
      const votes = { useful: 1, notUseful: 0, myVote: 'USEFUL' };
      votesService.vote.mockResolvedValue(votes);

      await http()
        .put(path)
        .set(auth())
        .send({ vote: 'USEFUL' })
        .expect(200, votes);
      expect(votesService.vote).toHaveBeenCalledWith(
        marta.userId,
        INCIDENT,
        'USEFUL',
      );
    });

    it.each([{}, { vote: null }, { vote: 'MAYBE' }])(
      'answers 400 to %j',
      async (body) => {
        await http().put(path).set(auth()).send(body).expect(400);
        expect(votesService.vote).not.toHaveBeenCalled();
      },
    );

    it('removes the vote of the caller', async () => {
      const votes = { useful: 0, notUseful: 0, myVote: null };
      votesService.remove.mockResolvedValue(votes);

      await http().delete(path).set(auth()).expect(200, votes);
      expect(votesService.remove).toHaveBeenCalledWith(marta.userId, INCIDENT);
    });
  });

  describe('with a blocked account', () => {
    const restriction = {
      reason: 'Spam',
      blockedAt: new Date('2026-12-12T08:00:00Z'),
      blockedUntil: null,
    };

    beforeEach(() => {
      blocks.assertNotBlocked.mockRejectedValue(
        new AccountBlockedException(restriction),
      );
    });

    it.each([
      ['post', '/incidents', 'create'],
      ['patch', `/incidents/${INCIDENT}`, 'update'],
    ] as const)(
      'answers 403 account_blocked to %s %s',
      async (method, path, handler) => {
        const { body } = await http()
          [method](path)
          .set(auth())
          .send({ type: 'DELAY', description: 'Retraso', routeId: LINE })
          .expect(403);
        expect(body).toMatchObject({
          statusCode: 403,
          errorCode: 'account_blocked',
          restriction: {
            reason: 'Spam',
            blockedAt: '2026-12-12T08:00:00.000Z',
            blockedUntil: null,
          },
        });
        expect(blocks.assertNotBlocked).toHaveBeenCalledWith(marta.userId);
        expect(service[handler]).not.toHaveBeenCalled();
      },
    );

    it('cannot vote, but can remove its vote', async () => {
      const path = `/incidents/${INCIDENT}/vote`;

      const { body } = await http()
        .put(path)
        .set(auth())
        .send({ vote: 'USEFUL' })
        .expect(403);
      expect(body).toMatchObject({ errorCode: 'account_blocked' });
      expect(votesService.vote).not.toHaveBeenCalled();
      await http().delete(path).set(auth()).expect(200);
    });

    it('can still read, and close what it reported', async () => {
      service.findMine.mockResolvedValue([]);
      await http().get('/me/incidents').set(auth()).expect(200);
      await http().delete(`/incidents/${INCIDENT}`).set(auth()).expect(204);
    });
  });
});
