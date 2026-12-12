import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { IncidentVote } from '../../database/entities/community/incident-vote.entity';
import { Incident } from '../../database/entities/community/incident.entity';
import {
  TDataSource,
  TIncidentValidation,
  TIncidentVote,
} from '../../database/enums';
import { IncidentVotesService } from './incident-votes.service';

const MARTA = '6f1c2e3d-0000-4000-8000-000000000001';
const JORDI = '6f1c2e3d-0000-4000-8000-000000000002';
const INCIDENT = 'c3d4e5f6-0000-4000-8000-000000000003';
const OTHER = 'c3d4e5f6-0000-4000-8000-000000000004';

const ofJordi = {
  incidentId: INCIDENT,
  userId: JORDI,
  source: TDataSource.COMMUNITY,
  validation: TIncidentValidation.UNCONFIRMED,
};

describe('IncidentVotesService', () => {
  let service: IncidentVotesService;
  const query = {
    select: jest.fn(),
    addSelect: jest.fn(),
    where: jest.fn(),
    setParameters: jest.fn(),
    groupBy: jest.fn(),
    getRawMany: jest.fn(),
  };
  const votesRepo = {
    createQueryBuilder: jest.fn(),
    upsert: jest.fn(),
    delete: jest.fn(),
  };
  const incidentsRepo = { findOneBy: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    query.select.mockReturnThis();
    query.addSelect.mockReturnThis();
    query.where.mockReturnThis();
    query.setParameters.mockReturnThis();
    query.groupBy.mockReturnThis();
    query.getRawMany.mockResolvedValue([]);
    votesRepo.createQueryBuilder.mockReturnValue(query);

    const moduleRef = await Test.createTestingModule({
      providers: [
        IncidentVotesService,
        { provide: getRepositoryToken(IncidentVote), useValue: votesRepo },
        { provide: getRepositoryToken(Incident), useValue: incidentsRepo },
      ],
    }).compile();

    service = moduleRef.get(IncidentVotesService);
  });

  describe('findFor', () => {
    it('returns the votes in the order of the ids, with one query', async () => {
      query.getRawMany.mockResolvedValue([
        {
          incidentId: OTHER,
          useful: 3,
          notUseful: 1,
          myVote: TIncidentVote.USEFUL,
        },
      ]);

      await expect(service.findFor([INCIDENT, OTHER], MARTA)).resolves.toEqual([
        { useful: 0, notUseful: 0, myVote: null },
        { useful: 3, notUseful: 1, myVote: TIncidentVote.USEFUL },
      ]);
      expect(query.getRawMany).toHaveBeenCalledTimes(1);
    });

    it('does not query without incidents', async () => {
      await expect(service.findFor([], null)).resolves.toEqual([]);
      expect(votesRepo.createQueryBuilder).not.toHaveBeenCalled();
    });
  });

  describe('vote', () => {
    it('saves or changes the vote and returns the new count', async () => {
      incidentsRepo.findOneBy.mockResolvedValue(ofJordi);
      query.getRawMany.mockResolvedValue([
        {
          incidentId: INCIDENT,
          useful: 0,
          notUseful: 1,
          myVote: TIncidentVote.NOT_USEFUL,
        },
      ]);

      await expect(
        service.vote(MARTA, INCIDENT, TIncidentVote.NOT_USEFUL),
      ).resolves.toEqual({
        useful: 0,
        notUseful: 1,
        myVote: TIncidentVote.NOT_USEFUL,
      });
      expect(votesRepo.upsert).toHaveBeenCalledWith(
        {
          incidentId: INCIDENT,
          userId: MARTA,
          vote: TIncidentVote.NOT_USEFUL,
        },
        ['incidentId', 'userId'],
      );
    });

    it('throws NotFound for an unknown incident', async () => {
      incidentsRepo.findOneBy.mockResolvedValue(null);

      await expect(
        service.vote(MARTA, INCIDENT, TIncidentVote.USEFUL),
      ).rejects.toThrow(NotFoundException);
      expect(votesRepo.upsert).not.toHaveBeenCalled();
    });

    it('throws NotFound for an incident an administrator dismissed', async () => {
      incidentsRepo.findOneBy.mockResolvedValue({
        ...ofJordi,
        validation: TIncidentValidation.DISMISSED,
      });

      await expect(
        service.vote(MARTA, INCIDENT, TIncidentVote.USEFUL),
      ).rejects.toThrow(NotFoundException);
      expect(votesRepo.upsert).not.toHaveBeenCalled();
    });

    it.each([
      ['of the user', { userId: MARTA }],
      ['official', { userId: null, source: TDataSource.OFFICIAL }],
    ])('throws Forbidden for an incident %s', async (_, fields) => {
      incidentsRepo.findOneBy.mockResolvedValue({ ...ofJordi, ...fields });

      await expect(
        service.vote(MARTA, INCIDENT, TIncidentVote.USEFUL),
      ).rejects.toThrow(ForbiddenException);
      expect(votesRepo.upsert).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('removes only the vote of the user and returns the count', async () => {
      incidentsRepo.findOneBy.mockResolvedValue(ofJordi);

      await expect(service.remove(MARTA, INCIDENT)).resolves.toEqual({
        useful: 0,
        notUseful: 0,
        myVote: null,
      });
      expect(votesRepo.delete).toHaveBeenCalledWith({
        incidentId: INCIDENT,
        userId: MARTA,
      });
    });

    it('throws NotFound for an unknown incident', async () => {
      incidentsRepo.findOneBy.mockResolvedValue(null);

      await expect(service.remove(MARTA, INCIDENT)).rejects.toThrow(
        NotFoundException,
      );
      expect(votesRepo.delete).not.toHaveBeenCalled();
    });
  });
});
