import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { In } from 'typeorm';
import { Route } from '../../database/entities/gtfs/route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { encodePolyline, winding } from '../../common/helpers/polyline.testing';
import { TRoute } from '../../database/enums';
import { OtpService } from '../otp/otp.service';
import { ProvidersService } from '../providers/providers.service';
import { LinesService } from './lines.service';

const FGC = '7d1f8a52-3c4e-4b8e-9a51-0f6f2c1d9e01';
const TMB = '0b7c4e1a-5d2f-4a3b-8c9d-1e2f3a4b5c6d';

const l6Row = {
  routeId: 'f0e1d2c3-0000-4000-8000-000000000006',
  agencyId: FGC,
  sourceId: 'L6',
  routeShortName: 'L6',
  routeLongName: 'Reina Elisenda - Pl. Catalunya',
  routeType: TRoute.SUBWAY,
  routeColor: 0x7a88bfff,
  routeTextColor: 0x000000ff,
  routeDesc: null,
  trips: [],
};
const l6 = l6Row as unknown as Route;

const v15 = {
  ...l6Row,
  routeId: 'f0e1d2c3-0000-4000-8000-000000000015',
  agencyId: TMB,
  sourceId: '2.215.3079',
  routeShortName: 'V15',
  routeLongName: 'Barceloneta - Av. Tibidabo',
  routeType: TRoute.BUS,
} as unknown as Route;

const l6Response = {
  routeId: l6.routeId,
  agencyId: FGC,
  sourceId: 'L6',
  routeShortName: 'L6',
  routeLongName: 'Reina Elisenda - Pl. Catalunya',
  routeType: TRoute.SUBWAY,
  routeColor: 0x7a88bfff,
  routeTextColor: 0x000000ff,
  routeDesc: null,
};

function stopRow(agencyId: string, sourceId: string, n: number): Stop {
  return {
    stopId: `a1b2c3d4-0000-4000-8000-00000000000${n}`,
    agencyId,
    sourceId,
    stopCode: null,
    stopName: sourceId,
    stopDesc: null,
    isWheelchairBoarding: null,
    geom: { type: 'Point', coordinates: [2.1 + n / 100, 41.4] },
  } as unknown as Stop;
}

function pattern(
  directionId: number,
  headsign: string | null,
  stops: string[],
  trips = 1,
) {
  return {
    directionId,
    headsign,
    trips: Array.from({ length: trips }, (_, i) => ({ gtfsId: `t${i}` })),
    stops: stops.map((gtfsId) => ({ gtfsId })),
  };
}

describe('LinesService', () => {
  let service: LinesService;
  const routesRepo = { find: jest.fn(), findOneBy: jest.fn() };
  const stopsRepo = { find: jest.fn() };
  const findOneOrFail = jest.fn();
  const graphql = jest.fn();

  beforeEach(async () => {
    jest.resetAllMocks();

    const moduleRef = await Test.createTestingModule({
      providers: [
        LinesService,
        { provide: getRepositoryToken(Route), useValue: routesRepo },
        { provide: getRepositoryToken(Stop), useValue: stopsRepo },
        { provide: ProvidersService, useValue: { findOneOrFail } },
        { provide: OtpService, useValue: { graphql } },
      ],
    }).compile();

    service = moduleRef.get(LinesService);
  });

  describe('findAll', () => {
    it('returns every line keyed by agencyId, ordered by name', async () => {
      routesRepo.find.mockResolvedValue([l6, v15]);

      const lines = await service.findAll();

      expect(routesRepo.find).toHaveBeenCalledWith({
        order: { routeShortName: 'ASC', routeLongName: 'ASC' },
      });
      expect(Object.keys(lines)).toEqual([FGC, TMB]);
      // trips is not part of the response
      expect(lines[FGC]).toEqual([l6Response]);
      expect(lines[TMB][0].routeShortName).toBe('V15');
    });
  });

  describe('findByAgency', () => {
    it('returns the lines of the agency', async () => {
      routesRepo.find.mockResolvedValue([l6]);

      const lines = await service.findByAgency(FGC);

      expect(findOneOrFail).toHaveBeenCalledWith(FGC);
      expect(routesRepo.find).toHaveBeenCalledWith({
        where: { agencyId: FGC },
        order: { routeShortName: 'ASC', routeLongName: 'ASC' },
      });
      expect(lines).toEqual([l6Response]);
    });

    it('throws NotFoundException if the agency does not exist', async () => {
      findOneOrFail.mockRejectedValue(new NotFoundException());

      await expect(service.findByAgency(FGC)).rejects.toThrow(
        NotFoundException,
      );
      expect(routesRepo.find).not.toHaveBeenCalled();
    });
  });

  describe('findOne', () => {
    it('throws NotFoundException if the line is not in the agency', async () => {
      findOneOrFail.mockResolvedValue({ agencyId: FGC, otpFeedId: 'fgc' });
      routesRepo.findOneBy.mockResolvedValue(null);

      await expect(service.findOne(FGC, l6.routeId)).rejects.toThrow(
        NotFoundException,
      );
      expect(routesRepo.findOneBy).toHaveBeenCalledWith({
        agencyId: FGC,
        routeId: l6.routeId,
      });
      expect(graphql).not.toHaveBeenCalled();
    });

    it('has no directions if the agency is not in OTP', async () => {
      findOneOrFail.mockResolvedValue({ agencyId: FGC, otpFeedId: null });
      routesRepo.findOneBy.mockResolvedValue(l6);

      const line = await service.findOne(FGC, l6.routeId);

      expect(line).toEqual({ ...l6Response, directions: [] });
      expect(graphql).not.toHaveBeenCalled();
    });

    it('takes the longest pattern of each direction_id', async () => {
      findOneOrFail.mockResolvedValue({ agencyId: TMB, otpFeedId: 'tmb' });
      routesRepo.findOneBy.mockResolvedValue(v15);
      graphql.mockResolvedValue({
        route: {
          patterns: [
            pattern(1, 'Barceloneta', ['tmb:C', 'tmb:B', 'tmb:A'], 188),
            pattern(0, 'Av. Tibidabo', ['tmb:B', 'tmb:C'], 12),
            pattern(0, 'Av. Tibidabo', ['tmb:A', 'tmb:B', 'tmb:C'], 194),
          ],
        },
      });
      const [a, b, c] = ['A', 'B', 'C'].map((id, i) => stopRow(TMB, id, i));
      stopsRepo.find.mockResolvedValue([c, a, b]);

      const line = await service.findOne(TMB, v15.routeId);

      expect(graphql).toHaveBeenCalledWith(expect.any(String), {
        id: 'tmb:2.215.3079',
      });
      expect(stopsRepo.find).toHaveBeenCalledWith({
        where: { agencyId: TMB, sourceId: In(['A', 'B', 'C']) },
      });
      expect(line.directions).toHaveLength(2);
      expect(line.directions[0]).toMatchObject({
        directionId: false,
        tripHeadsign: 'Av. Tibidabo',
        shapeId: null,
      });
      expect(line.directions[0].stops.map((s) => s.sourceId)).toEqual([
        'A',
        'B',
        'C',
      ]);
      expect(line.directions[1].directionId).toBe(true);
      expect(line.directions[1].stops.map((s) => s.stopId)).toEqual([
        c.stopId,
        b.stopId,
        a.stopId,
      ]);
    });

    it('tells directions apart by headsign when there is no direction_id', async () => {
      findOneOrFail.mockResolvedValue({ agencyId: FGC, otpFeedId: 'fgc' });
      routesRepo.findOneBy.mockResolvedValue(l6);
      graphql.mockResolvedValue({
        route: {
          patterns: [
            pattern(-1, 'Sarrià', ['fgc:RE', 'fgc:SR'], 3),
            pattern(-1, 'Reina Elisenda', ['fgc:SR', 'fgc:RE'], 5),
            pattern(-1, 'Sarrià', ['fgc:RE', 'fgc:SR'], 9),
          ],
        },
      });
      stopsRepo.find.mockResolvedValue([
        stopRow(FGC, 'RE', 1),
        stopRow(FGC, 'SR', 2),
      ]);

      const line = await service.findOne(FGC, l6.routeId);

      expect(
        line.directions.map((d) => [d.directionId, d.tripHeadsign]),
      ).toEqual([
        [null, 'Reina Elisenda'],
        [null, 'Sarrià'],
      ]);
    });

    it('names the directions of TRAM after their last stop', async () => {
      findOneOrFail.mockResolvedValue({ agencyId: FGC, otpFeedId: 'tbx' });
      routesRepo.findOneBy.mockResolvedValue(l6);
      const run = (names: string[], trips: number) => ({
        ...pattern(-1, null, names, trips),
        stops: names.map((name) => ({ gtfsId: `tbx:${name}`, name })),
      });
      graphql.mockResolvedValue({
        route: {
          patterns: [
            run(['Francesc Macià', 'Bon Viatge'], 3),
            run(['Bon Viatge', 'Francesc Macià'], 5),
            run(['Francesc Macià', 'Bon Viatge'], 9),
          ],
        },
      });
      stopsRepo.find.mockResolvedValue([]);

      const line = await service.findOne(FGC, l6.routeId);

      expect(
        line.directions.map((d) => [d.directionId, d.tripHeadsign]),
      ).toEqual([
        [null, 'Bon Viatge'],
        [null, 'Francesc Macià'],
      ]);
    });

    it('keeps one direction for the short runs of Renfe', async () => {
      findOneOrFail.mockResolvedValue({ agencyId: FGC, otpFeedId: 'renfe' });
      routesRepo.findOneBy.mockResolvedValue(l6);
      graphql.mockResolvedValue({
        route: {
          patterns: [
            pattern(-1, null, ['renfe:A', 'renfe:B', 'renfe:C']),
            pattern(-1, null, ['renfe:A', 'renfe:B']),
          ],
        },
      });
      stopsRepo.find.mockResolvedValue([]);

      const line = await service.findOne(FGC, l6.routeId);

      expect(line.directions).toHaveLength(1);
    });

    it('leaves out the stops that are not in the database', async () => {
      findOneOrFail.mockResolvedValue({ agencyId: FGC, otpFeedId: 'fgc' });
      routesRepo.findOneBy.mockResolvedValue(l6);
      graphql.mockResolvedValue({
        route: {
          patterns: [pattern(0, 'Sarrià', ['fgc:RE', 'fgc:XX', 'fgc:SR'])],
        },
      });
      stopsRepo.find.mockResolvedValue([
        stopRow(FGC, 'RE', 1),
        stopRow(FGC, 'SR', 2),
      ]);

      const line = await service.findOne(FGC, l6.routeId);

      expect(line.directions[0].stops.map((s) => s.sourceId)).toEqual([
        'RE',
        'SR',
      ]);
    });

    it('has no directions if OTP does not know the route', async () => {
      findOneOrFail.mockResolvedValue({ agencyId: FGC, otpFeedId: 'fgc' });
      routesRepo.findOneBy.mockResolvedValue(l6);
      graphql.mockResolvedValue({ route: null });

      const line = await service.findOne(FGC, l6.routeId);

      expect(line.directions).toEqual([]);
      expect(stopsRepo.find).not.toHaveBeenCalled();
    });
  });

  describe('findGeometry', () => {
    const path = (positions: [number, number][]) => ({
      points: encodePolyline(positions),
    });

    it('throws NotFoundException if the agency does not exist', async () => {
      findOneOrFail.mockRejectedValue(new NotFoundException());

      await expect(service.findGeometry(FGC, l6.routeId)).rejects.toThrow(
        NotFoundException,
      );
      expect(routesRepo.findOneBy).not.toHaveBeenCalled();
    });

    it('throws NotFoundException if the line is not in the agency', async () => {
      findOneOrFail.mockResolvedValue({ agencyId: FGC, otpFeedId: 'fgc' });
      routesRepo.findOneBy.mockResolvedValue(null);

      await expect(service.findGeometry(FGC, l6.routeId)).rejects.toThrow(
        NotFoundException,
      );
      expect(routesRepo.findOneBy).toHaveBeenCalledWith({
        agencyId: FGC,
        routeId: l6.routeId,
      });
      expect(graphql).not.toHaveBeenCalled();
    });

    it('has no features if the agency is not in OTP', async () => {
      findOneOrFail.mockResolvedValue({ agencyId: FGC, otpFeedId: null });
      routesRepo.findOneBy.mockResolvedValue(l6);

      await expect(service.findGeometry(FGC, l6.routeId)).resolves.toEqual({
        type: 'FeatureCollection',
        features: [],
      });
      expect(graphql).not.toHaveBeenCalled();
    });

    it('has no features if OTP does not know the route', async () => {
      findOneOrFail.mockResolvedValue({ agencyId: FGC, otpFeedId: 'fgc' });
      routesRepo.findOneBy.mockResolvedValue(l6);
      graphql.mockResolvedValue({ route: null });

      const geometry = await service.findGeometry(FGC, l6.routeId);

      expect(geometry.features).toEqual([]);
    });

    it('returns the path of the longest pattern of each direction', async () => {
      findOneOrFail.mockResolvedValue({ agencyId: TMB, otpFeedId: 'tmb' });
      routesRepo.findOneBy.mockResolvedValue(v15);
      graphql.mockResolvedValue({
        route: {
          patterns: [
            {
              ...pattern(1, 'Barceloneta', ['tmb:C', 'tmb:B', 'tmb:A']),
              patternGeometry: path([
                [2.15, 41.4],
                [2.18, 41.38],
              ]),
            },
            {
              ...pattern(0, 'Av. Tibidabo', ['tmb:B', 'tmb:C']),
              patternGeometry: path([
                [2.17, 41.39],
                [2.15, 41.4],
              ]),
            },
            {
              ...pattern(0, 'Av. Tibidabo', ['tmb:A', 'tmb:B', 'tmb:C']),
              patternGeometry: path([
                [2.18, 41.38],
                [2.17, 41.39],
                [2.15, 41.4],
              ]),
            },
          ],
        },
      });

      const geometry = await service.findGeometry(TMB, v15.routeId);

      expect(graphql).toHaveBeenCalledWith(
        expect.stringContaining('patternGeometry { points }'),
        { id: 'tmb:2.215.3079' },
      );
      expect(stopsRepo.find).not.toHaveBeenCalled();
      expect(geometry.type).toBe('FeatureCollection');
      expect(geometry.features).toEqual([
        {
          type: 'Feature',
          geometry: {
            type: 'LineString',
            coordinates: [
              [2.18, 41.38],
              [2.17, 41.39],
              [2.15, 41.4],
            ],
          },
          properties: {
            directionId: false,
            tripHeadsign: 'Av. Tibidabo',
            approximate: false,
          },
        },
        {
          type: 'Feature',
          geometry: {
            type: 'LineString',
            coordinates: [
              [2.15, 41.4],
              [2.18, 41.38],
            ],
          },
          properties: {
            directionId: true,
            tripHeadsign: 'Barceloneta',
            approximate: false,
          },
        },
      ]);
    });

    it('joins the stops of a direction without a path', async () => {
      findOneOrFail.mockResolvedValue({ agencyId: FGC, otpFeedId: 'fgc' });
      routesRepo.findOneBy.mockResolvedValue(l6);
      graphql.mockResolvedValue({
        route: {
          patterns: [
            {
              ...pattern(-1, 'Sarrià', []),
              stops: [
                { gtfsId: 'fgc:RE', lat: 41.399, lon: 2.118 },
                { gtfsId: 'fgc:SR', lat: 41.399, lon: 2.121 },
              ],
              patternGeometry: null,
            },
          ],
        },
      });

      const geometry = await service.findGeometry(FGC, l6.routeId);

      expect(geometry.features).toHaveLength(1);
      expect(geometry.features[0].geometry.coordinates).toEqual([
        [2.118, 41.399],
        [2.121, 41.399],
      ]);
      expect(geometry.features[0].properties.approximate).toBe(true);
    });

    it('answers in less than 200 KB for a long bus line', async () => {
      const outward = winding(12000);
      const back = [...outward].reverse();
      findOneOrFail.mockResolvedValue({ agencyId: TMB, otpFeedId: 'tmb' });
      routesRepo.findOneBy.mockResolvedValue(v15);
      graphql.mockResolvedValue({
        route: {
          patterns: [
            {
              ...pattern(0, 'Av. Tibidabo', ['tmb:A']),
              patternGeometry: path(outward),
            },
            {
              ...pattern(1, 'Barceloneta', ['tmb:A']),
              patternGeometry: path(back),
            },
          ],
        },
      });

      const geometry = await service.findGeometry(TMB, v15.routeId);

      const bytes = Buffer.byteLength(JSON.stringify(geometry));
      const unsimplified = Buffer.byteLength(JSON.stringify([outward, back]));
      expect(unsimplified).toBeGreaterThan(200 * 1024);
      expect(bytes).toBeLessThan(200 * 1024);
      const [first] = geometry.features;
      expect(first.geometry.coordinates[0]).toEqual([2.05, 41.35]);
      expect(first.geometry.coordinates.length).toBeGreaterThan(50);
    });
  });

  describe('findByIds', () => {
    it('returns the given lines', async () => {
      routesRepo.find.mockResolvedValue([l6]);

      const lines = await service.findByIds([l6.routeId]);

      expect(routesRepo.find).toHaveBeenCalledWith({
        where: { routeId: In([l6.routeId]) },
        order: { routeShortName: 'ASC', routeLongName: 'ASC' },
      });
      expect(lines).toEqual([l6Response]);
    });

    it('does not query the database without ids', async () => {
      await expect(service.findByIds([])).resolves.toEqual([]);
      expect(routesRepo.find).not.toHaveBeenCalled();
    });
  });
});
