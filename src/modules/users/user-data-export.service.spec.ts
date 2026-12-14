import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { UserIdentity } from '../../database/entities/auth/user-identity.entity';
import { ArrivalReport } from '../../database/entities/community/arrival-report.entity';
import { ChatMessage } from '../../database/entities/community/chat-message.entity';
import { ContentReport } from '../../database/entities/community/content-report.entity';
import { IncidentVote } from '../../database/entities/community/incident-vote.entity';
import { Incident } from '../../database/entities/community/incident.entity';
import { OccupancyReport } from '../../database/entities/community/occupancy-report.entity';
import { UserBlock } from '../../database/entities/community/user-block.entity';
import { DeviceToken } from '../../database/entities/user/device-token.entity';
import { GoogleCalendarLink } from '../../database/entities/user/google-calendar-link.entity';
import { UserAvatar } from '../../database/entities/user/user-avatar.entity';
import { UserSettings } from '../../database/entities/user/user-settings.entity';
import { UserSubscription } from '../../database/entities/user/user-subscription.entity';
import type { User } from '../../database/entities/user/user.entity';
import {
  TAppealStatus,
  TArrivalMatchMethod,
  TArrivalReportStatus,
  TDataSource,
  TFrequentPlace,
  TIdentityProvider,
  TIncident,
  TIncidentVote,
  TOccupancyLevel,
  TPlatform,
  TReportReason,
  TReportStatus,
  TReportTarget,
  TimePreference,
  TSubscription,
  TTripKind,
} from '../../database/enums';
import { FavouriteLinesService } from '../favourite-lines/favourite-lines.service';
import { FavouriteRoutesService } from '../favourite-routes/favourite-routes.service';
import { FavouriteLocationsService } from '../favourite-locations/favourite-locations.service';
import { AllowedTransitMode } from '../routes/enums/allowed-transit-mode.enum';
import { RoutingPreference } from '../routes/enums/routing-preference.enum';
import { ScheduledTripsService } from '../scheduled-trips/scheduled-trips.service';
import { TripHistoryService } from '../trip-history/trip-history.service';
import { FavouriteStationsService } from '../favourite-stations/favourite-stations.service';
import { UserDataExportService } from './user-data-export.service';

const USER = '6f1c2e3d-0000-4000-8000-000000000001';
const ROUTE = 'a1b2c3d4-0000-4000-8000-000000000001';
const STOP = 'b1b2c3d4-0000-4000-8000-000000000001';
const AGENCY = '7d1f8a52-3c4e-4b8e-9a51-0f6f2c1d9e01';
const CREATED = new Date('2026-11-20T08:00:00Z');

const martaFields = {
  userId: USER,
  nickname: 'marta.vila',
  email: 'marta@example.com',
  preferredName: 'Marta',
  bio: 'Vaig en bus a la uni',
  birthDate: '2003-03-12',
  isPremium: false,
  walkingSpeed: 1.4,
  bikingSpeed: 4.5,
  deletedAt: null,
};

// As @AuthUser() gives it: without the password, which is never selected
const marta = martaFields as User;

const settings = {
  userId: USER,
  language: 'es',
  vibrateOnArrival: true,
  notifyIncidents: false,
  notifyDeparture: true,
  departureNotice: 5,
  recommendationsEnabled: true,
  routingPreference: RoutingPreference.LESS_WALKING,
  transitModes: [AllowedTransitMode.BUS, AllowedTransitMode.TRAM],
  wheelchair: true,
  useOwnBike: false,
  useBikeShare: true,
};

const tripRecord = {
  kind: TTripKind.SEARCHED,
  originName: 'Casa',
  originLat: 41.387,
  originLon: 2.17,
  destinationName: 'Feina',
  destinationType: TFrequentPlace.WORK,
  destinationLat: 41.4,
  destinationLon: 2.19,
  timeMode: TimePreference.DEPART_AT,
  plannedAt: CREATED,
  createdAt: CREATED,
};

const avatar = {
  userId: USER,
  contentType: 'image/png',
  image: Buffer.from([0x89, 0x50, 0x4e, 0x47]),
  updatedAt: CREATED,
};

const identity = {
  provider: TIdentityProvider.GOOGLE,
  subject: '1234567890',
  userId: USER,
};

const device = {
  token: 'fcm-registration-token',
  userId: USER,
  platform: TPlatform.ANDROID,
  createdAt: CREATED,
  lastSeenAt: CREATED,
};

const googleCalendarLink = {
  userId: USER,
  refreshToken: Buffer.from('encrypted'),
  account: 'marta@gmail.com',
  connectedAt: CREATED,
};

const subscription = {
  subscriptionId: 'd1b2c3d4-0000-4000-8000-000000000001',
  userId: USER,
  agencyId: AGENCY,
  type: TSubscription.TRANSIT_PASS,
  zones: 1,
  validUntil: '2026-12-31',
};

const incident = {
  incidentId: 'e1b2c3d4-0000-4000-8000-000000000001',
  type: TIncident.DELAY,
  source: TDataSource.COMMUNITY,
  agencyId: null,
  routeId: ROUTE,
  stopId: null,
  userId: USER,
  description: 'Va amb retard',
  startsAt: CREATED,
  endsAt: null,
  createdAt: CREATED,
};

const vote = {
  incidentId: 'e1b2c3d4-0000-4000-8000-000000000002',
  userId: USER,
  vote: TIncidentVote.USEFUL,
  createdAt: CREATED,
};

const message = {
  messageId: 'f1b2c3d4-0000-4000-8000-000000000001',
  userId: USER,
  routeId: ROUTE,
  content: 'Hola!',
  createdAt: CREATED,
};

const arrivalReport = {
  reportId: '01b2c3d4-0000-4000-8000-000000000001',
  userId: USER,
  routeId: ROUTE,
  stopId: STOP,
  directionId: true,
  tripSourceId: 'T-1',
  serviceDate: '2026-11-20',
  stopSequence: 3,
  scheduledAt: CREATED,
  officialExpectedAt: null,
  observedAt: CREATED,
  vehicleId: null,
  reportedVehicleLabel: null,
  matchMethod: TArrivalMatchMethod.TIME,
  isAmbiguous: false,
  status: TArrivalReportStatus.PUBLISHED,
  createdAt: CREATED,
};

const occupancyReport = {
  reportId: '51b2c3d4-0000-4000-8000-000000000001',
  userId: USER,
  routeId: ROUTE,
  tripSourceId: 'T-1',
  serviceDate: '2026-11-20',
  vehicleId: 'V-7',
  stopId: null,
  level: TOccupancyLevel.FULL,
  reportedAt: CREATED,
};

const report = {
  reportId: '11b2c3d4-0000-4000-8000-000000000001',
  reporterId: USER,
  targetType: TReportTarget.CHAT_MESSAGE,
  targetId: '21b2c3d4-0000-4000-8000-000000000001',
  // Someone else's data: not in the export
  content: 'Compra seguidors',
  authorId: '31b2c3d4-0000-4000-8000-000000000001',
  reason: TReportReason.SPAM,
  comment: null,
  status: TReportStatus.PENDING,
  createdAt: CREATED,
};

const appeal = {
  appealId: '41b2c3d4-0000-4000-8000-000000000001',
  status: TAppealStatus.PENDING,
  message: 'Ha estat un malentès',
  createdAt: CREATED,
  resolution: null,
};

const block = {
  userId: USER,
  reason: 'Spam',
  blockedAt: CREATED,
  blockedUntil: null,
  liftedAt: null,
  appeals: [{ ...appeal, resolvedById: null }],
};

const favouriteStation = { stationId: STOP, name: 'Casa' };
const favouriteLocation = {
  favouriteLocationId: 'l1',
  name: 'Platja',
  color: 0x7a88bfff,
  geom: { type: 'Point', coordinates: [2.19, 41.38] },
};
const favouriteLine = { routeId: ROUTE, name: 'Al cole' };
const favouriteRoute = { favouriteRouteId: 'r1', name: 'A la feina' };
const scheduledTrip = { id: 't1', name: 'Feina' };

describe('UserDataExportService', () => {
  let service: UserDataExportService;
  const repo = () => ({ find: jest.fn(), findOneBy: jest.fn() });
  const settingsRepo = repo();
  const avatarsRepo = repo();
  const identitiesRepo = repo();
  const devicesRepo = repo();
  const subscriptionsRepo = repo();
  const incidentsRepo = repo();
  const votesRepo = repo();
  const messagesRepo = repo();
  const arrivalReportsRepo = repo();
  const occupancyReportsRepo = repo();
  const reportsRepo = repo();
  const blocksRepo = repo();
  const googleCalendarLinksRepo = repo();
  const favouriteStations = { findAll: jest.fn() };
  const favouriteLocations = { findAll: jest.fn() };
  const favouriteLines = { findAll: jest.fn() };
  const favouriteRoutes = { findAll: jest.fn() };
  const scheduledTrips = { findAll: jest.fn() };
  const tripHistory = { findAll: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    settingsRepo.findOneBy.mockResolvedValue(settings);
    avatarsRepo.findOneBy.mockResolvedValue(avatar);
    identitiesRepo.find.mockResolvedValue([identity]);
    devicesRepo.find.mockResolvedValue([device]);
    subscriptionsRepo.find.mockResolvedValue([subscription]);
    incidentsRepo.find.mockResolvedValue([incident]);
    votesRepo.find.mockResolvedValue([vote]);
    messagesRepo.find.mockResolvedValue([message]);
    arrivalReportsRepo.find.mockResolvedValue([arrivalReport]);
    occupancyReportsRepo.find.mockResolvedValue([occupancyReport]);
    reportsRepo.find.mockResolvedValue([report]);
    blocksRepo.find.mockResolvedValue([block]);
    googleCalendarLinksRepo.findOneBy.mockResolvedValue(googleCalendarLink);
    favouriteStations.findAll.mockResolvedValue([favouriteStation]);
    favouriteLocations.findAll.mockResolvedValue([favouriteLocation]);
    favouriteLines.findAll.mockResolvedValue([favouriteLine]);
    favouriteRoutes.findAll.mockResolvedValue([favouriteRoute]);
    scheduledTrips.findAll.mockResolvedValue([scheduledTrip]);
    tripHistory.findAll.mockResolvedValue([{ userId: USER, ...tripRecord }]);

    const moduleRef = await Test.createTestingModule({
      providers: [
        UserDataExportService,
        { provide: getRepositoryToken(UserSettings), useValue: settingsRepo },
        { provide: getRepositoryToken(UserAvatar), useValue: avatarsRepo },
        { provide: getRepositoryToken(UserIdentity), useValue: identitiesRepo },
        { provide: getRepositoryToken(DeviceToken), useValue: devicesRepo },
        {
          provide: getRepositoryToken(UserSubscription),
          useValue: subscriptionsRepo,
        },
        { provide: getRepositoryToken(Incident), useValue: incidentsRepo },
        { provide: getRepositoryToken(IncidentVote), useValue: votesRepo },
        { provide: getRepositoryToken(ChatMessage), useValue: messagesRepo },
        {
          provide: getRepositoryToken(ArrivalReport),
          useValue: arrivalReportsRepo,
        },
        {
          provide: getRepositoryToken(OccupancyReport),
          useValue: occupancyReportsRepo,
        },
        { provide: getRepositoryToken(ContentReport), useValue: reportsRepo },
        { provide: getRepositoryToken(UserBlock), useValue: blocksRepo },
        {
          provide: getRepositoryToken(GoogleCalendarLink),
          useValue: googleCalendarLinksRepo,
        },
        { provide: FavouriteStationsService, useValue: favouriteStations },
        { provide: FavouriteLocationsService, useValue: favouriteLocations },
        { provide: FavouriteLinesService, useValue: favouriteLines },
        { provide: FavouriteRoutesService, useValue: favouriteRoutes },
        { provide: ScheduledTripsService, useValue: scheduledTrips },
        { provide: TripHistoryService, useValue: tripHistory },
      ],
    }).compile();

    service = moduleRef.get(UserDataExportService);
  });

  it('gathers every personal datum of the user', async () => {
    const data = await service.export(marta);

    expect(data.exportedAt).toBeInstanceOf(Date);
    expect(data.profile).toEqual({
      userId: USER,
      nickname: 'marta.vila',
      email: 'marta@example.com',
      preferredName: 'Marta',
      bio: 'Vaig en bus a la uni',
      birthDate: '2003-03-12',
      isPremium: false,
      walkingSpeed: 1.4,
      bikingSpeed: 4.5,
    });
    expect(data.avatar).toEqual({
      contentType: 'image/png',
      updatedAt: CREATED,
      data: 'iVBORw==',
    });
    expect(data.settings).toEqual({
      language: 'es',
      vibrateOnArrival: true,
      notifyIncidents: false,
      notifyDeparture: true,
      departureNotice: 5,
      recommendationsEnabled: true,
      routingPreference: RoutingPreference.LESS_WALKING,
      transitModes: [AllowedTransitMode.BUS, AllowedTransitMode.TRAM],
      wheelchair: true,
      useOwnBike: false,
      useBikeShare: true,
    });
    expect(data.linkedAccounts).toEqual([
      { provider: TIdentityProvider.GOOGLE, subject: '1234567890' },
    ]);
    expect(data.devices).toEqual([
      { platform: TPlatform.ANDROID, createdAt: CREATED, lastSeenAt: CREATED },
    ]);
    expect(data.subscriptions).toEqual([
      {
        subscriptionId: subscription.subscriptionId,
        agencyId: AGENCY,
        type: TSubscription.TRANSIT_PASS,
        zones: 1,
        validUntil: '2026-12-31',
      },
    ]);
    expect(data.favouriteStations).toEqual([favouriteStation]);
    expect(data.favouriteLocations).toEqual([favouriteLocation]);
    expect(data.favouriteLines).toEqual([favouriteLine]);
    expect(data.favouriteRoutes).toEqual([favouriteRoute]);
    expect(data.scheduledTrips).toEqual([scheduledTrip]);
    expect(data.tripHistory).toEqual([tripRecord]);
    expect(data.googleCalendar).toEqual({
      account: 'marta@gmail.com',
      connectedAt: CREATED,
    });
    expect(data.incidents).toEqual([
      {
        incidentId: incident.incidentId,
        type: TIncident.DELAY,
        source: TDataSource.COMMUNITY,
        agencyId: null,
        routeId: ROUTE,
        stopId: null,
        description: 'Va amb retard',
        startsAt: CREATED,
        endsAt: null,
        createdAt: CREATED,
      },
    ]);
    expect(data.incidentVotes).toEqual([
      {
        incidentId: vote.incidentId,
        vote: TIncidentVote.USEFUL,
        createdAt: CREATED,
      },
    ]);
    expect(data.chatMessages).toEqual([
      {
        messageId: message.messageId,
        routeId: ROUTE,
        content: 'Hola!',
        createdAt: CREATED,
      },
    ]);
    expect(data.arrivalReports).toEqual([
      {
        reportId: arrivalReport.reportId,
        routeId: ROUTE,
        stopId: STOP,
        directionId: true,
        tripSourceId: 'T-1',
        serviceDate: '2026-11-20',
        stopSequence: 3,
        scheduledAt: CREATED,
        observedAt: CREATED,
        reportedVehicleLabel: null,
        status: TArrivalReportStatus.PUBLISHED,
      },
    ]);
    expect(data.occupancyReports).toEqual([
      {
        reportId: occupancyReport.reportId,
        routeId: ROUTE,
        tripSourceId: 'T-1',
        serviceDate: '2026-11-20',
        vehicleId: 'V-7',
        stopId: null,
        level: TOccupancyLevel.FULL,
        reportedAt: CREATED,
      },
    ]);
    expect(data.contentReports).toEqual([
      {
        reportId: report.reportId,
        targetType: TReportTarget.CHAT_MESSAGE,
        targetId: report.targetId,
        reason: TReportReason.SPAM,
        comment: null,
        status: TReportStatus.PENDING,
        createdAt: CREATED,
      },
    ]);
    expect(data.blocks).toEqual([
      {
        reason: 'Spam',
        blockedAt: CREATED,
        blockedUntil: null,
        liftedAt: null,
        appeals: [appeal],
      },
    ]);
  });

  it('reads only the rows of the user', async () => {
    await service.export(marta);

    expect(settingsRepo.findOneBy).toHaveBeenCalledWith({ userId: USER });
    expect(avatarsRepo.findOneBy).toHaveBeenCalledWith({ userId: USER });
    expect(googleCalendarLinksRepo.findOneBy).toHaveBeenCalledWith({
      userId: USER,
    });
    for (const { find } of [
      identitiesRepo,
      devicesRepo,
      subscriptionsRepo,
      incidentsRepo,
      votesRepo,
      messagesRepo,
      arrivalReportsRepo,
      occupancyReportsRepo,
      blocksRepo,
    ]) {
      expect(find).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: USER } }),
      );
    }
    expect(reportsRepo.find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { reporterId: USER } }),
    );
    expect(favouriteStations.findAll).toHaveBeenCalledWith(USER);
    expect(favouriteLocations.findAll).toHaveBeenCalledWith(USER);
    expect(favouriteLines.findAll).toHaveBeenCalledWith(USER);
    expect(favouriteRoutes.findAll).toHaveBeenCalledWith(USER);
    expect(scheduledTrips.findAll).toHaveBeenCalledWith(USER);
  });

  it('gives null settings while the user keeps the defaults', async () => {
    settingsRepo.findOneBy.mockResolvedValue(null);

    const data = await service.export(marta);

    expect(data.settings).toBeNull();
  });

  it('gives a null avatar if the user has no picture', async () => {
    avatarsRepo.findOneBy.mockResolvedValue(null);

    const data = await service.export(marta);

    expect(data.avatar).toBeNull();
  });

  it('gives a null googleCalendar if it is not connected', async () => {
    googleCalendarLinksRepo.findOneBy.mockResolvedValue(null);

    const data = await service.export(marta);

    expect(data.googleCalendar).toBeNull();
  });

  it('leaves out passwords and push tokens', async () => {
    const data = await service.export({
      ...martaFields,
      passwordSeed: Buffer.alloc(16),
      passwordHash: Buffer.alloc(32),
    } as User);

    const json = JSON.stringify(data);
    expect(json).not.toContain('password');
    expect(json).not.toContain('fcm-registration-token');
    expect(json).not.toContain('"token"');
    expect(json).not.toContain('refreshToken');
  });
});
