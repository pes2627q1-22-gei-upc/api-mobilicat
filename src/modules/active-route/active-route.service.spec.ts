import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import type { Route } from '../../database/entities/gtfs/route.entity';
import type { Stop } from '../../database/entities/gtfs/stop.entity';
import type { ActiveRoute } from '../../database/entities/user/active-route.entity';
import { ActiveRouteService } from './active-route.service';
import type {
  AffectationDetector,
  FollowedRoute,
} from './affectation-detector.service';

const NOW = new Date('2026-12-14T10:00:00Z');
const agency = { otpFeedId: 'tmb' };
const stretch = {
  sequence: 1,
  lineName: 'L3',
  routeId: 'l3',
  fromStopId: 'sants',
  toStopId: 'diagonal',
  intermediateStopIds: [],
  scheduledStartTime: '2026-12-14T10:05:00Z',
  endTime: '2026-12-14T10:20:00Z',
};
const dto = {
  destinationName: 'Diagonal',
  endsAt: '2026-12-14T10:25:00Z',
  stretches: [stretch],
};

describe('ActiveRouteService', () => {
  const activeRoutes = {
    upsert: jest.fn(),
    findOneBy: jest.fn(),
    delete: jest.fn(),
  };
  const routes = { find: jest.fn() };
  const stops = { find: jest.fn() };
  const detect = jest.fn();
  const service = new ActiveRouteService(
    activeRoutes as unknown as Repository<ActiveRoute>,
    routes as unknown as Repository<Route>,
    stops as unknown as Repository<Stop>,
    { detect } as unknown as AffectationDetector,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    jest.useFakeTimers({ now: NOW });
    detect.mockImplementation((routes: FollowedRoute[]) =>
      Promise.resolve(routes),
    );
    routes.find.mockResolvedValue([{ routeId: 'l3', sourceId: '1.3', agency }]);
    stops.find.mockResolvedValue([
      { locationId: 'sants', sourceId: '1.1', agency },
      { locationId: 'diagonal', sourceId: '1.2', agency },
    ]);
  });

  afterEach(() => jest.useRealTimers());

  it('saves the only route of the user, with the ids of the planner', async () => {
    const response = await service.start('marta', dto);

    expect(activeRoutes.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'marta',
        stretches: [
          {
            ...stretch,
            otp: {
              routeId: 'tmb:1.3',
              fromStopId: 'tmb:1.1',
              toStopId: 'tmb:1.2',
            },
          },
        ],
      }),
      ['userId'],
    );
    expect(response).toEqual({
      activeRouteId: expect.any(String) as string,
      destinationName: 'Diagonal',
      startedAt: NOW,
      endsAt: new Date(dto.endsAt),
      affectations: [],
    });
  });

  it('follows a line that is not in the planner only by its incidents', async () => {
    routes.find.mockResolvedValue([
      { routeId: 'l3', sourceId: '1.3', agency: { otpFeedId: null } },
    ]);
    await service.start('marta', dto);
    expect(activeRoutes.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ stretches: [{ ...stretch, otp: null }] }),
      ['userId'],
    );
  });

  it.each(['2026-12-14T10:00:00Z', '2026-12-15T10:00:01Z'])(
    'refuses an arrival at %s',
    async (endsAt) => {
      await expect(service.start('marta', { ...dto, endsAt })).rejects.toThrow(
        BadRequestException,
      );
      expect(activeRoutes.upsert).not.toHaveBeenCalled();
    },
  );

  it('404 without an active route', async () => {
    activeRoutes.findOneBy.mockResolvedValue(null);
    await expect(service.find('marta')).rejects.toThrow(NotFoundException);
  });
});
