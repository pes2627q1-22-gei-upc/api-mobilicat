import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Not } from 'typeorm';
import { Incident } from '../../database/entities/community/incident.entity';
import { Route } from '../../database/entities/gtfs/route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import {
  TDataSource,
  TIncident,
  TIncidentValidation,
  TIncidentVote,
} from '../../database/enums';
import { IncidentStatus } from './enums/incident-status.enum';
import { statusWhere } from './helpers/incident-validity.helper';
import { IncidentVotesService } from './incident-votes.service';
import { IncidentsService } from './incidents.service';

const NOW = new Date('2026-11-27T12:00:00Z');
const MARTA = '6f1c2e3d-0000-4000-8000-000000000001';
const JORDI = '6f1c2e3d-0000-4000-8000-000000000002';
const TMB = '7d1f8a52-3c4e-4b8e-9a51-0f6f2c1d9e01';
const FGC = '7d1f8a52-3c4e-4b8e-9a51-0f6f2c1d9e02';
const V15 = 'a1b2c3d4-0000-4000-8000-000000000001';
const STOP = 'b2c3d4e5-0000-4000-8000-000000000002';
const INCIDENT = 'c3d4e5f6-0000-4000-8000-000000000003';

const NO_VOTES = { useful: 0, notUseful: 0, myVote: null };

const v15 = { routeId: V15, agencyId: TMB };
const stop = { locationId: STOP, agencyId: TMB };

/** An active incident of Marta at a stop, as the repository returns it. */
function incident(fields: Partial<Incident> = {}): Incident {
  return {
    incidentId: INCIDENT,
    type: TIncident.DELAY,
    source: TDataSource.COMMUNITY,
    agencyId: TMB,
    routeId: V15,
    locationId: STOP,
    location: {
      locationId: STOP,
      geom: { type: 'Point', coordinates: [2.1734, 41.3851] },
    },
    userId: MARTA,
    description: 'Retraso de 15 minutos',
    validation: TIncidentValidation.UNCONFIRMED,
    startsAt: new Date('2026-11-27T11:30:00Z'),
    endsAt: new Date('2026-11-27T13:30:00Z'),
    createdAt: new Date('2026-11-27T11:30:05Z'),
    ...fields,
  } as Incident;
}

describe('IncidentsService', () => {
  let service: IncidentsService;
  const incidentsRepo = {
    find: jest.fn(),
    findOne: jest.fn(),
    findOneBy: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  };
  const routesRepo = { findOneBy: jest.fn() };
  const stopsRepo = { findOneBy: jest.fn() };
  const votesService = { findFor: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    // Only Date: the testing module and the promises keep real timers
    jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate'] });
    votesService.findFor.mockImplementation((ids: string[]) =>
      Promise.resolve(ids.map(() => NO_VOTES)),
    );
    incidentsRepo.create.mockImplementation((fields: Partial<Incident>) => ({
      ...fields,
    }));
    incidentsRepo.save.mockImplementation((fields: Partial<Incident>) =>
      Promise.resolve({ ...fields, incidentId: INCIDENT }),
    );

    const moduleRef = await Test.createTestingModule({
      providers: [
        IncidentsService,
        { provide: getRepositoryToken(Incident), useValue: incidentsRepo },
        { provide: getRepositoryToken(Route), useValue: routesRepo },
        { provide: getRepositoryToken(Stop), useValue: stopsRepo },
        { provide: IncidentVotesService, useValue: votesService },
      ],
    }).compile();

    service = moduleRef.get(IncidentsService);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('findAll', () => {
    it('returns the active incidents by default, in the API shape', async () => {
      incidentsRepo.find.mockResolvedValue([incident()]);

      const result = await service.findAll({}, null);

      expect(incidentsRepo.find).toHaveBeenCalledWith({
        // Never the ones an administrator dismissed
        where: statusWhere(IncidentStatus.ACTIVE, NOW).map((condition) => ({
          ...condition,
          validation: Not(TIncidentValidation.DISMISSED),
        })),
        relations: { location: true },
        order: { startsAt: 'DESC' },
        take: 100,
      });
      expect(result).toEqual([
        {
          incidentId: INCIDENT,
          type: TIncident.DELAY,
          source: TDataSource.COMMUNITY,
          status: IncidentStatus.ACTIVE,
          validation: TIncidentValidation.UNCONFIRMED,
          agencyId: TMB,
          routeId: V15,
          stopId: STOP,
          location: { type: 'Point', coordinates: [2.1734, 41.3851] },
          description: 'Retraso de 15 minutos',
          startsAt: new Date('2026-11-27T11:30:00Z'),
          endsAt: new Date('2026-11-27T13:30:00Z'),
          createdAt: new Date('2026-11-27T11:30:05Z'),
          isMine: false,
          votes: NO_VOTES,
        },
      ]);
    });

    it('adds the filters to every branch of the state', async () => {
      incidentsRepo.find.mockResolvedValue([]);

      await service.findAll(
        {
          routeId: V15,
          stopId: STOP,
          type: TIncident.DETOUR,
          status: IncidentStatus.ACTIVE,
        },
        null,
      );

      const filters = {
        routeId: V15,
        locationId: STOP,
        type: 'DETOUR',
        validation: Not(TIncidentValidation.DISMISSED),
      };
      expect(incidentsRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: statusWhere(IncidentStatus.ACTIVE, NOW).map((condition) => ({
            ...condition,
            ...filters,
          })),
        }),
      );
    });

    it('marks the incidents of the caller', async () => {
      incidentsRepo.find.mockResolvedValue([
        incident(),
        incident({ userId: JORDI }),
        incident({ userId: null, source: TDataSource.OFFICIAL }),
      ]);

      const result = await service.findAll({}, MARTA);

      expect(result.map((item) => item.isMine)).toEqual([true, false, false]);
    });

    it('gives each incident its votes, reading them once', async () => {
      const voted = { useful: 2, notUseful: 1, myVote: TIncidentVote.USEFUL };
      incidentsRepo.find.mockResolvedValue([
        incident({ incidentId: V15 }),
        incident(),
      ]);
      votesService.findFor.mockResolvedValue([NO_VOTES, voted]);

      const result = await service.findAll({}, JORDI);

      expect(result.map((item) => item.votes)).toEqual([NO_VOTES, voted]);
      expect(votesService.findFor).toHaveBeenCalledTimes(1);
      expect(votesService.findFor).toHaveBeenCalledWith([V15, INCIDENT], JORDI);
    });

    it('has no location without a stop', async () => {
      incidentsRepo.find.mockResolvedValue([
        incident({ locationId: null, location: null }),
      ]);

      const [result] = await service.findAll({}, null);

      expect(result).toMatchObject({ stopId: null, location: null });
    });
  });

  describe('findMine', () => {
    it("returns the user's incidents in any state", async () => {
      incidentsRepo.find.mockResolvedValue([
        incident({ endsAt: new Date('2026-11-27T11:45:00Z') }),
      ]);

      const result = await service.findMine(MARTA);

      expect(incidentsRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: MARTA } }),
      );
      expect(result[0]).toMatchObject({
        status: IncidentStatus.EXPIRED,
        isMine: true,
      });
    });
  });

  describe('findOne', () => {
    it('returns the incident', async () => {
      incidentsRepo.findOne.mockResolvedValue(incident());

      await expect(service.findOne(INCIDENT, null)).resolves.toMatchObject({
        incidentId: INCIDENT,
      });
    });

    it('returns a dismissed one only to its author', async () => {
      const dismissed = incident({ validation: TIncidentValidation.DISMISSED });
      incidentsRepo.findOne.mockResolvedValue(dismissed);

      await expect(service.findOne(INCIDENT, MARTA)).resolves.toMatchObject({
        validation: 'DISMISSED',
      });
      for (const other of [JORDI, null]) {
        await expect(service.findOne(INCIDENT, other)).rejects.toThrow(
          NotFoundException,
        );
      }
    });

    it('throws NotFound for an unknown id', async () => {
      incidentsRepo.findOne.mockResolvedValue(null);

      await expect(service.findOne(INCIDENT, null)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('create', () => {
    const body = {
      type: TIncident.DELAY,
      description: 'Retraso de 15 minutos',
    };

    beforeEach(() => {
      incidentsRepo.findOne.mockResolvedValue(incident());
    });

    it('saves a community incident of the user on a line, for 2 h', async () => {
      routesRepo.findOneBy.mockResolvedValue(v15);

      const result = await service.create(MARTA, { ...body, routeId: V15 });

      expect(incidentsRepo.save).toHaveBeenCalledWith({
        ...body,
        source: TDataSource.COMMUNITY,
        agencyId: TMB,
        routeId: V15,
        locationId: null,
        userId: MARTA,
        startsAt: NOW,
        endsAt: new Date('2026-11-27T14:00:00Z'),
      });
      expect(stopsRepo.findOneBy).not.toHaveBeenCalled();
      expect(result.incidentId).toBe(INCIDENT);
    });

    it('takes the operator of the stop', async () => {
      stopsRepo.findOneBy.mockResolvedValue({ ...stop, agencyId: FGC });

      await service.create(MARTA, { ...body, stopId: STOP });

      expect(stopsRepo.findOneBy).toHaveBeenCalledWith({ locationId: STOP });
      expect(incidentsRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          agencyId: FGC,
          routeId: null,
          locationId: STOP,
        }),
      );
    });

    it('accepts a line and a stop of the same operator', async () => {
      routesRepo.findOneBy.mockResolvedValue(v15);
      stopsRepo.findOneBy.mockResolvedValue(stop);

      await service.create(MARTA, { ...body, routeId: V15, stopId: STOP });

      expect(incidentsRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ routeId: V15, locationId: STOP }),
      );
    });

    it('rejects a line and a stop of different operators', async () => {
      routesRepo.findOneBy.mockResolvedValue(v15);
      stopsRepo.findOneBy.mockResolvedValue({ ...stop, agencyId: FGC });

      await expect(
        service.create(MARTA, { ...body, routeId: V15, stopId: STOP }),
      ).rejects.toThrow(BadRequestException);
      expect(incidentsRepo.save).not.toHaveBeenCalled();
    });

    it('throws NotFound for an unknown line', async () => {
      routesRepo.findOneBy.mockResolvedValue(null);

      await expect(
        service.create(MARTA, { ...body, routeId: V15 }),
      ).rejects.toThrow(NotFoundException);
      expect(incidentsRepo.save).not.toHaveBeenCalled();
    });

    it('throws NotFound for an unknown stop', async () => {
      stopsRepo.findOneBy.mockResolvedValue(null);

      await expect(
        service.create(MARTA, { ...body, stopId: STOP }),
      ).rejects.toThrow(NotFoundException);
    });

    it('rejects dates out of limits before reading the database', async () => {
      await expect(
        service.create(MARTA, {
          ...body,
          routeId: V15,
          startsAt: '2026-11-26T12:00:00Z',
        }),
      ).rejects.toThrow(BadRequestException);
      expect(routesRepo.findOneBy).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    beforeEach(() => {
      incidentsRepo.findOneBy.mockResolvedValue(incident());
      incidentsRepo.findOne.mockResolvedValue(incident());
    });

    it('changes only the fields sent, on the incident of the user', async () => {
      await service.update(MARTA, INCIDENT, {
        description: 'Retraso de 30 minutos',
        endsAt: '2026-11-27T15:00:00Z',
      });

      expect(incidentsRepo.update).toHaveBeenCalledWith(
        { incidentId: INCIDENT, userId: MARTA },
        {
          description: 'Retraso de 30 minutos',
          endsAt: new Date('2026-11-27T15:00:00Z'),
        },
      );
    });

    it.each([
      ['a new text', { description: 'Cortada' }, { validation: 'UNCONFIRMED' }],
      ['the same text', { description: 'Retraso de 15 minutos' }, {}],
    ])('a confirmed one, with %s', async (_, body, reset) => {
      const confirmed = incident({ validation: TIncidentValidation.CONFIRMED });
      incidentsRepo.findOneBy.mockResolvedValue(confirmed);
      incidentsRepo.findOne.mockResolvedValue(confirmed);

      await service.update(MARTA, INCIDENT, body);

      expect(incidentsRepo.update).toHaveBeenCalledWith(
        { incidentId: INCIDENT, userId: MARTA },
        { ...body, ...reset },
      );
    });

    it('reads without writing for an empty body', async () => {
      await service.update(MARTA, INCIDENT, {});

      expect(incidentsRepo.update).not.toHaveBeenCalled();
      expect(incidentsRepo.findOne).toHaveBeenCalled();
    });

    it('rejects an end more than 24 h after the start', async () => {
      await expect(
        service.update(MARTA, INCIDENT, { endsAt: '2026-11-28T12:00:00Z' }),
      ).rejects.toThrow(BadRequestException);
      expect(incidentsRepo.update).not.toHaveBeenCalled();
    });

    it('throws NotFound for an unknown id', async () => {
      incidentsRepo.findOneBy.mockResolvedValue(null);

      await expect(service.update(MARTA, INCIDENT, {})).rejects.toThrow(
        NotFoundException,
      );
    });

    it.each([
      ['of another user', { userId: JORDI }],
      ['official', { userId: null, source: TDataSource.OFFICIAL }],
    ])('throws Forbidden for an incident %s', async (_, fields) => {
      incidentsRepo.findOneBy.mockResolvedValue(incident(fields));

      await expect(
        service.update(MARTA, INCIDENT, { description: 'x' }),
      ).rejects.toThrow(ForbiddenException);
      expect(incidentsRepo.update).not.toHaveBeenCalled();
    });

    it('throws Conflict for an incident that has ended', async () => {
      incidentsRepo.findOneBy.mockResolvedValue(
        incident({ endsAt: new Date('2026-11-27T11:45:00Z') }),
      );

      await expect(
        service.update(MARTA, INCIDENT, { description: 'x' }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('close', () => {
    it('ends an active incident now', async () => {
      incidentsRepo.findOneBy.mockResolvedValue(incident());

      await service.close(MARTA, INCIDENT);

      expect(incidentsRepo.update).toHaveBeenCalledWith(
        { incidentId: INCIDENT, userId: MARTA },
        { endsAt: NOW },
      );
      expect(incidentsRepo.delete).not.toHaveBeenCalled();
    });

    it('deletes an incident that has not started', async () => {
      incidentsRepo.findOneBy.mockResolvedValue(
        incident({
          startsAt: new Date('2026-11-27T18:00:00Z'),
          endsAt: new Date('2026-11-27T20:00:00Z'),
        }),
      );

      await service.close(MARTA, INCIDENT);

      expect(incidentsRepo.delete).toHaveBeenCalledWith({
        incidentId: INCIDENT,
        userId: MARTA,
      });
      expect(incidentsRepo.update).not.toHaveBeenCalled();
    });

    it('throws Forbidden for an incident of another user', async () => {
      incidentsRepo.findOneBy.mockResolvedValue(incident({ userId: JORDI }));

      await expect(service.close(MARTA, INCIDENT)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('throws Conflict for an incident that has ended', async () => {
      incidentsRepo.findOneBy.mockResolvedValue(
        incident({ endsAt: new Date('2026-11-27T11:45:00Z') }),
      );

      await expect(service.close(MARTA, INCIDENT)).rejects.toThrow(
        ConflictException,
      );
    });
  });
});
