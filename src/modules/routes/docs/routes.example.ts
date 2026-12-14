import { DelayBasis } from '../../delays/enums/delay-basis.enum';
import { TRoute } from '../../../database/enums';
import { AlertResponseDto } from '../dto/alert-response.dto';
import { PlaceResponseDto } from '../dto/place-response.dto';
import { RoutesResponseDto } from '../dto/routes-response.dto';
import { AlertCause } from '../enums/alert-cause.enum';
import { AlertEffect } from '../enums/alert-effect.enum';
import { CongestionLevel } from '../../aprop/enums/congestion-level.enum';
import { AlertSeverity } from '../enums/alert-severity.enum';
import { ReliabilityFactor, ReliabilityLevel } from '../enums/reliability.enum';
import { StretchMode } from '../enums/stretch-mode.enum';

// Example answers of GET /routes for the Swagger docs. Request:
// from=41.3851,2.1734 (Ciutat Vella) to=41.4036,2.1744 (Sagrada Família),
// time=2026-11-12T08:30:00+01:00 (07:30Z), DEPART_AT, modes=WALK,
// PUBLIC_TRANSPORT,BIKE_SHARE,CAR. Typed as the DTO so it cannot drift from
// the schema; routes.example.spec.ts checks that the numbers add up. A BIKE
// or WALK only route looks like the CAR one, so it is not shown.

type Position = [number, number];

const ORIGIN: Position = [2.1734, 41.3851];
const DESTINATION: Position = [2.1744, 41.4036];
const JAUME_I: Position = [2.1779, 41.384];
const URQUINAONA: Position = [2.173, 41.3891];
const PASSEIG_DE_GRACIA: Position = [2.1675, 41.3916];
const GIRONA: Position = [2.17, 41.3955];
const VERDAGUER_L4: Position = [2.1673, 41.3993];
const VERDAGUER_L5: Position = [2.1677, 41.3998];
const SAGRADA_FAMILIA_L5: Position = [2.1748, 41.4038];
const BICING_LAIETANA: Position = [2.1765, 41.3858];
const BICING_MARINA: Position = [2.176, 41.4027];

const TMB_AGENCY_ID = '0a7c2f4e-5b1d-4c3a-9e8f-2d6b4a1c7e90';
const STOP_IDS = {
  jaumeI: 'c1a2b3c4-d5e6-4f70-8a91-b2c3d4e5f601',
  urquinaona: 'c1a2b3c4-d5e6-4f70-8a91-b2c3d4e5f602',
  passeigDeGracia: 'c1a2b3c4-d5e6-4f70-8a91-b2c3d4e5f603',
  girona: 'c1a2b3c4-d5e6-4f70-8a91-b2c3d4e5f604',
  verdaguerL4: 'c1a2b3c4-d5e6-4f70-8a91-b2c3d4e5f605',
  verdaguerL5: 'c1a2b3c4-d5e6-4f70-8a91-b2c3d4e5f606',
  sagradaFamiliaL5: 'c1a2b3c4-d5e6-4f70-8a91-b2c3d4e5f607',
};
const STATION_IDS = {
  laietana: 'e7f8a9b0-c1d2-4e3f-9a4b-5c6d7e8f9a01',
  marina: 'e7f8a9b0-c1d2-4e3f-9a4b-5c6d7e8f9a02',
};

const point = (coordinates: Position) => ({
  type: 'Point' as const,
  coordinates,
});
const line = (...coordinates: Position[]) => ({
  type: 'LineString' as const,
  coordinates,
});
const place = (
  name: string | null,
  position: Position,
  ids: { stopId?: string; stationId?: string } = {},
): PlaceResponseDto => ({
  name,
  point: point(position),
  stopId: ids.stopId ?? null,
  stationId: ids.stationId ?? null,
});

// The points sent in the request have no name: the client labels them
const origin = place(null, ORIGIN);
const destination = place(null, DESTINATION);
const jaumeI = place('Jaume I', JAUME_I, { stopId: STOP_IDS.jaumeI });
const verdaguerL4 = place('Verdaguer', VERDAGUER_L4, {
  stopId: STOP_IDS.verdaguerL4,
});
const verdaguerL5 = place('Verdaguer', VERDAGUER_L5, {
  stopId: STOP_IDS.verdaguerL5,
});
const sagradaFamiliaL5 = place('Sagrada Família', SAGRADA_FAMILIA_L5, {
  stopId: STOP_IDS.sagradaFamiliaL5,
});
const bicingLaietana = place('Via Laietana, 23', BICING_LAIETANA, {
  stationId: STATION_IDS.laietana,
});
const bicingMarina = place('Marina, 199', BICING_MARINA, {
  stationId: STATION_IDS.marina,
});

const L4_ROUTE_ID = '4c1e8a2b-7d3f-4e9a-8b5c-1f2d3e4a5b64';
const L5_ROUTE_ID = '5d2f9b3c-8e4a-4fab-9c6d-2a3e4f5b6c75';

// About two lines, so it appears in full in both metro stretches
const strikeAlert: AlertResponseDto = {
  id: 'tmb:VAGA-20261112',
  effect: AlertEffect.REDUCED_SERVICE,
  cause: AlertCause.STRIKE,
  severity: AlertSeverity.WARNING,
  header: 'Vaga: serveis mínims del 50% a la L4 i la L5',
  description:
    "Durant la vaga hi haurà menys trens i els temps d'espera seran més " +
    'llargs.',
  language: 'ca',
  url: 'https://www.tmb.cat/ca/estat-servei',
  activeFrom: '2026-11-12T04:00:00Z',
  activeUntil: '2026-11-12T23:00:00Z',
  routeIds: [L4_ROUTE_ID, L5_ROUTE_ID],
  stopIds: [],
};

// About the alighting stop of the L5 stretch. The operator sent no
// description, URL, severity or end
const liftAlert: AlertResponseDto = {
  id: 'tmb:ASC-1093',
  effect: AlertEffect.ACCESSIBILITY_ISSUE,
  cause: AlertCause.TECHNICAL_PROBLEM,
  severity: AlertSeverity.UNKNOWN_SEVERITY,
  header: 'Ascensor fuera de servicio en Sagrada Família (L5)',
  description: null,
  language: 'es',
  url: null,
  activeFrom: '2026-11-10T06:45:00Z',
  activeUntil: null,
  routeIds: [],
  stopIds: [STOP_IDS.sagradaFamiliaL5],
};

// A fair at Verdaguer: the crowd where the user changes from L4 to L5
const transferCongestion = {
  level: CongestionLevel.MEDIUM,
  factor: 0.45,
  eventsCount: 3,
};

export const ROUTES_EXAMPLE: RoutesResponseDto = {
  routes: [
    {
      // Door to door by car: a single stretch, no walking. Arrives first
      startTime: '2026-11-12T07:31:00Z',
      endTime: '2026-11-12T07:44:00Z',
      durationSeconds: 780,
      distanceMeters: 3100,
      walkDistanceMeters: 0,
      transfers: 0,
      reliability: null,
      stretches: [
        {
          sequence: 0,
          mode: StretchMode.CAR,
          startTime: '2026-11-12T07:31:00Z',
          endTime: '2026-11-12T07:44:00Z',
          durationSeconds: 780,
          distanceMeters: 3100,
          from: origin,
          to: destination,
          geometry: line(
            ORIGIN,
            [2.1772, 41.3868],
            [2.1795, 41.3935],
            [2.1772, 41.4012],
            DESTINATION,
          ),
        },
      ],
    },
    {
      // Walk, L4 (running 2 minutes late), change platforms, L5 (no live
      // data), walk. Some crowd at the transfer: 0.5 minutes of penalty
      // (07:54:00 to sort), still before the shared bike
      startTime: '2026-11-12T07:31:00Z',
      endTime: '2026-11-12T07:53:30Z',
      durationSeconds: 1350,
      distanceMeters: 4140,
      walkDistanceMeters: 730,
      transfers: 1,
      reliability: {
        score: 66,
        level: ReliabilityLevel.MEDIUM,
        factors: [
          { factor: ReliabilityFactor.PUNCTUALITY, value: 90, penalty: 4 },
          { factor: ReliabilityFactor.TRANSFERS, value: 1, penalty: 5 },
          { factor: ReliabilityFactor.TRANSFER_MARGIN, value: 150, penalty: 5 },
          // The strike. The lift does not make the trip slower
          { factor: ReliabilityFactor.INCIDENTS, value: 1, penalty: 20 },
        ],
      },
      congestionLevel: CongestionLevel.MEDIUM,
      congestionPenaltyMin: 0.5,
      stretches: [
        {
          sequence: 0,
          mode: StretchMode.WALK,
          startTime: '2026-11-12T07:31:00Z',
          endTime: '2026-11-12T07:36:00Z',
          durationSeconds: 300,
          distanceMeters: 380,
          from: origin,
          to: jaumeI,
          geometry: line(ORIGIN, [2.1752, 41.3846], JAUME_I),
        },
        {
          sequence: 1,
          mode: StretchMode.PUBLIC_TRANSPORT,
          transitMode: TRoute.SUBWAY,
          startTime: '2026-11-12T07:38:30Z',
          endTime: '2026-11-12T07:44:30Z',
          scheduledStartTime: '2026-11-12T07:36:30Z',
          scheduledEndTime: '2026-11-12T07:42:30Z',
          realtime: true,
          expectedDelay: null,
          durationSeconds: 360,
          distanceMeters: 2650,
          from: jaumeI,
          to: verdaguerL4,
          geometry: line(
            JAUME_I,
            URQUINAONA,
            PASSEIG_DE_GRACIA,
            GIRONA,
            VERDAGUER_L4,
          ),
          agencyId: TMB_AGENCY_ID,
          agencyName: 'TMB',
          routeId: L4_ROUTE_ID,
          lineShortName: 'L4',
          lineLongName: 'La Pau - Trinitat Nova',
          color: '#FFC72C',
          textColor: '#000000',
          headsign: 'Trinitat Nova',
          tripId: '7e3a1c5d-9f2b-4a6c-8d7e-3b4c5d6e7f80',
          journeyId: 'VE1COjQ6MjAyNjExMTI6MDczNg',
          fromStopSequence: 8,
          toStopSequence: 12,
          numStops: 4,
          intermediateStops: [
            {
              stopId: STOP_IDS.urquinaona,
              name: 'Urquinaona',
              point: point(URQUINAONA),
              stopSequence: 9,
            },
            {
              stopId: STOP_IDS.passeigDeGracia,
              name: 'Passeig de Gràcia',
              point: point(PASSEIG_DE_GRACIA),
              stopSequence: 10,
            },
            {
              stopId: STOP_IDS.girona,
              name: 'Girona',
              point: point(GIRONA),
              stopSequence: 11,
            },
          ],
          alerts: [strikeAlert],
          boardingCongestion: {
            level: CongestionLevel.LOW,
            factor: 0.25,
            eventsCount: 1,
          },
          alightingCongestion: transferCongestion,
        },
        {
          // Change of platform inside the station: same name, other stop
          sequence: 2,
          mode: StretchMode.WALK,
          startTime: '2026-11-12T07:44:30Z',
          endTime: '2026-11-12T07:47:30Z',
          durationSeconds: 180,
          distanceMeters: 210,
          from: verdaguerL4,
          to: verdaguerL5,
          geometry: line(VERDAGUER_L4, VERDAGUER_L5),
        },
        {
          // Waits 2:30 at the platform (07:47:30 to 07:50:00)
          sequence: 3,
          mode: StretchMode.PUBLIC_TRANSPORT,
          transitMode: TRoute.SUBWAY,
          startTime: '2026-11-12T07:50:00Z',
          endTime: '2026-11-12T07:51:30Z',
          scheduledStartTime: '2026-11-12T07:50:00Z',
          scheduledEndTime: '2026-11-12T07:51:30Z',
          realtime: false,
          expectedDelay: {
            seconds: 70,
            sampleSize: 30,
            basis: DelayBasis.WEEKDAY_AND_TIME,
          },
          durationSeconds: 90,
          distanceMeters: 760,
          from: verdaguerL5,
          to: sagradaFamiliaL5,
          geometry: line(VERDAGUER_L5, [2.1712, 41.4018], SAGRADA_FAMILIA_L5),
          agencyId: TMB_AGENCY_ID,
          agencyName: 'TMB',
          routeId: L5_ROUTE_ID,
          lineShortName: 'L5',
          lineLongName: "Cornellà Centre - Vall d'Hebron",
          color: '#0077C8',
          textColor: '#FFFFFF',
          headsign: "Vall d'Hebron",
          tripId: '8f4b2d6e-1a3c-4b7d-9e8f-4c5d6e7f8091',
          journeyId: 'VE1COjU6MjAyNjExMTI6MDc1MA',
          fromStopSequence: 15,
          toStopSequence: 16,
          numStops: 1,
          intermediateStops: [],
          alerts: [strikeAlert, liftAlert],
          boardingCongestion: transferCongestion,
          alightingCongestion: {
            level: CongestionLevel.LOW,
            factor: 0.3,
            eventsCount: 2,
          },
        },
        {
          sequence: 4,
          mode: StretchMode.WALK,
          startTime: '2026-11-12T07:51:30Z',
          endTime: '2026-11-12T07:53:30Z',
          durationSeconds: 120,
          distanceMeters: 140,
          from: sagradaFamiliaL5,
          to: destination,
          geometry: line(SAGRADA_FAMILIA_L5, DESTINATION),
        },
      ],
    },
    {
      // Walk to a Bicing station, ride, walk. Arrives a minute after the
      // metro, so it comes last. No public transport: no alerts
      startTime: '2026-11-12T07:31:00Z',
      endTime: '2026-11-12T07:54:30Z',
      durationSeconds: 1410,
      distanceMeters: 3230,
      walkDistanceMeters: 330,
      transfers: 0,
      reliability: null,
      stretches: [
        {
          sequence: 0,
          mode: StretchMode.WALK,
          startTime: '2026-11-12T07:31:00Z',
          endTime: '2026-11-12T07:34:00Z',
          durationSeconds: 180,
          distanceMeters: 200,
          from: origin,
          to: bicingLaietana,
          geometry: line(ORIGIN, BICING_LAIETANA),
        },
        {
          // Starts a minute after arriving: the time to pick up the bike
          sequence: 1,
          mode: StretchMode.BIKE_SHARE,
          startTime: '2026-11-12T07:35:00Z',
          endTime: '2026-11-12T07:52:00Z',
          durationSeconds: 1020,
          distanceMeters: 2900,
          from: bicingLaietana,
          to: bicingMarina,
          geometry: line(
            BICING_LAIETANA,
            [2.177, 41.3925],
            [2.1765, 41.399],
            BICING_MARINA,
          ),
        },
        {
          sequence: 2,
          mode: StretchMode.WALK,
          startTime: '2026-11-12T07:52:00Z',
          endTime: '2026-11-12T07:54:30Z',
          durationSeconds: 150,
          distanceMeters: 130,
          from: bicingMarina,
          to: destination,
          geometry: line(BICING_MARINA, [2.175, 41.4032], DESTINATION),
        },
      ],
    },
  ],
};

export const NO_ROUTE_EXAMPLE: RoutesResponseDto = { routes: [] };
