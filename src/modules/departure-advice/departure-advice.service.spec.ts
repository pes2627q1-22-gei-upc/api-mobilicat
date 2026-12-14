import { ServiceUnavailableException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { RoutesService } from '../routes/routes.service';
import { TimePreference } from '../../database/enums';
import { StretchMode } from '../routes/enums/stretch-mode.enum';
import { DepartureAdviceService } from './departure-advice.service';

const QUERY = {
  from: { lat: 41.387, lon: 2.17 },
  to: { lat: 41.4036, lon: 2.1744 },
  limit: 3,
};

describe('DepartureAdviceService', () => {
  let service: DepartureAdviceService;
  const plan = jest.fn<
    ReturnType<RoutesService['plan']>,
    Parameters<RoutesService['plan']>
  >();

  beforeEach(async () => {
    plan.mockReset().mockResolvedValue({ routes: [] });
    jest
      .spyOn(Date, 'now')
      .mockReturnValue(Date.parse('2026-12-15T08:00:00.750Z'));
    const moduleRef = await Test.createTestingModule({
      providers: [
        DepartureAdviceService,
        { provide: RoutesService, useValue: { plan } },
      ],
    }).compile();
    service = moduleRef.get(DepartureAdviceService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('plans from the location of the user now, with public transport', async () => {
    await service.find(QUERY);

    expect(plan).toHaveBeenCalledTimes(1);
    expect(plan.mock.calls[0][0]).toMatchObject({
      from: QUERY.from,
      to: QUERY.to,
      time: '2026-12-15T08:00:00Z',
      timePreference: TimePreference.DEPART_AT,
      modes: [StretchMode.PUBLIC_TRANSPORT],
      limit: 10,
    });
  });

  it('answers with no departures when there are no routes', async () => {
    await expect(service.find(QUERY)).resolves.toEqual({
      generatedAt: '2026-12-15T08:00:00Z',
      departures: [],
    });
  });

  it('lets the 503 of the planner through', async () => {
    plan.mockRejectedValue(new ServiceUnavailableException('down'));

    await expect(service.find(QUERY)).rejects.toThrow(
      ServiceUnavailableException,
    );
  });
});
