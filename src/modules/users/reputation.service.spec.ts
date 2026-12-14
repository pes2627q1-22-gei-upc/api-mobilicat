import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ArrivalReport } from '../../database/entities/community/arrival-report.entity';
import { Incident } from '../../database/entities/community/incident.entity';
import { TIncidentValidation } from '../../database/enums';
import { ReputationService } from './reputation.service';

const MARTA = '6f1c2e3d-0000-4000-8000-000000000001';

describe('ReputationService', () => {
  let service: ReputationService;
  const query = {
    select: jest.fn(),
    addSelect: jest.fn(),
    leftJoin: jest.fn(),
    where: jest.fn(),
    setParameters: jest.fn(),
    getRawOne: jest.fn(),
  };

  const queryArrivals = jest.fn();

  beforeEach(async () => {
    jest.resetAllMocks();
    queryArrivals.mockResolvedValue([{ validated: 0, rewarded: 0 }]);
    query.select.mockReturnThis();
    query.addSelect.mockReturnThis();
    query.leftJoin.mockReturnThis();
    query.where.mockReturnThis();
    query.setParameters.mockReturnThis();

    const moduleRef = await Test.createTestingModule({
      providers: [
        ReputationService,
        {
          provide: getRepositoryToken(Incident),
          useValue: { createQueryBuilder: () => query },
        },
        {
          provide: getRepositoryToken(ArrivalReport),
          useValue: { query: queryArrivals },
        },
      ],
    }).compile();

    service = moduleRef.get(ReputationService);
  });

  it.each([
    { useful: 0, notUseful: 0, points: 0 },
    { useful: 6, notUseful: 2, points: 10 },
    { useful: 1, notUseful: 5, points: 0 },
  ])(
    'gives $points points for $useful useful and $notUseful not useful votes',
    async ({ useful, notUseful, points }) => {
      const counts = {
        incidentsPublished: 4,
        usefulVotesReceived: useful,
        notUsefulVotesReceived: notUseful,
      };
      query.getRawOne.mockResolvedValue(counts);

      await expect(service.find(MARTA)).resolves.toEqual({
        points,
        ...counts,
        arrivalReportsValidated: 0,
      });
    },
  );

  it.each([
    { useful: 0, notUseful: 0, validated: 3, rewarded: 3, points: 3 },
    { useful: 1, notUseful: 4, validated: 3, rewarded: 3, points: 1 },
    // More than the daily limit: they count, but without points
    { useful: 2, notUseful: 0, validated: 8, rewarded: 5, points: 9 },
  ])(
    'adds the points of $rewarded of $validated validated arrival reports',
    async ({ useful, notUseful, validated, rewarded, points }) => {
      query.getRawOne.mockResolvedValue({
        incidentsPublished: 1,
        usefulVotesReceived: useful,
        notUsefulVotesReceived: notUseful,
      });
      queryArrivals.mockResolvedValue([{ validated, rewarded }]);

      await expect(service.find(MARTA)).resolves.toMatchObject({
        points,
        arrivalReportsValidated: validated,
      });
      expect(queryArrivals).toHaveBeenCalledWith(
        expect.stringContaining('"arrival_reports"'),
        [MARTA, 2, 5],
      );
    },
  );

  it('leaves out the votes of dismissed incidents', async () => {
    query.getRawOne.mockResolvedValue({
      incidentsPublished: 0,
      usefulVotesReceived: 0,
      notUsefulVotesReceived: 0,
    });

    await service.find(MARTA);

    expect(query.leftJoin).toHaveBeenCalledWith(
      expect.anything(),
      'v',
      expect.stringContaining('i.validation != :dismissed'),
    );
    expect(query.setParameters).toHaveBeenCalledWith(
      expect.objectContaining({ dismissed: TIncidentValidation.DISMISSED }),
    );
  });
});
