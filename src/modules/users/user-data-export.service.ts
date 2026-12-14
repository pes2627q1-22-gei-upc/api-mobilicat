import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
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
import { TripRecord } from '../../database/entities/user/trip-record.entity';
import { UserAvatar } from '../../database/entities/user/user-avatar.entity';
import { UserSettings } from '../../database/entities/user/user-settings.entity';
import { UserSubscription } from '../../database/entities/user/user-subscription.entity';
import { User } from '../../database/entities/user/user.entity';
import { toUserResponse } from '../auth/auth.service';
import { FavouriteLinesService } from '../favourite-lines/favourite-lines.service';
import { FavouriteLocationsService } from '../favourite-locations/favourite-locations.service';
import { FavouriteRoutesService } from '../favourite-routes/favourite-routes.service';
import { FavouriteStationsService } from '../favourite-stations/favourite-stations.service';
import { toAppealResponse } from '../moderation/blocks.service';
import { ScheduledTripsService } from '../scheduled-trips/scheduled-trips.service';
import { TripHistoryService } from '../trip-history/trip-history.service';
import {
  ArrivalReportExportDto,
  AvatarExportDto,
  BlockExportDto,
  ChatMessageExportDto,
  ContentReportExportDto,
  DeviceExportDto,
  GoogleCalendarExportDto,
  IncidentExportDto,
  IncidentVoteExportDto,
  LinkedAccountExportDto,
  OccupancyReportExportDto,
  SettingsExportDto,
  SubscriptionExportDto,
  TripRecordExportDto,
  UserDataExportDto,
} from './dto/user-data-export.dto';

function toSettings(settings: UserSettings): SettingsExportDto {
  return {
    language: settings.language,
    vibrateOnArrival: settings.vibrateOnArrival,
    notifyIncidents: settings.notifyIncidents,
    notifyDeparture: settings.notifyDeparture,
    departureNotice: settings.departureNotice,
    recommendationsEnabled: settings.recommendationsEnabled,
    routingPreference: settings.routingPreference,
    transitModes: settings.transitModes,
    wheelchair: settings.wheelchair,
    useOwnBike: settings.useOwnBike,
    useBikeShare: settings.useBikeShare,
  };
}

function toTripRecord(record: TripRecord): TripRecordExportDto {
  return {
    kind: record.kind,
    originName: record.originName,
    originLat: record.originLat,
    originLon: record.originLon,
    destinationName: record.destinationName,
    destinationType: record.destinationType,
    destinationLat: record.destinationLat,
    destinationLon: record.destinationLon,
    timeMode: record.timeMode,
    plannedAt: record.plannedAt,
    createdAt: record.createdAt,
  };
}

function toAvatar(avatar: UserAvatar): AvatarExportDto {
  return {
    contentType: avatar.contentType,
    updatedAt: avatar.updatedAt,
    data: avatar.image.toString('base64'),
  };
}

function toLinkedAccount(identity: UserIdentity): LinkedAccountExportDto {
  return { provider: identity.provider, subject: identity.subject };
}

// Without the FCM token: it is a credential to push to the device
function toDevice(device: DeviceToken): DeviceExportDto {
  return {
    platform: device.platform,
    createdAt: device.createdAt,
    lastSeenAt: device.lastSeenAt,
  };
}

// Without the token: it is a credential to write in their calendar
function toGoogleCalendar(link: GoogleCalendarLink): GoogleCalendarExportDto {
  return { account: link.account, connectedAt: link.connectedAt };
}

function toSubscription(subscription: UserSubscription): SubscriptionExportDto {
  return {
    subscriptionId: subscription.subscriptionId,
    agencyId: subscription.agencyId,
    type: subscription.type,
    zones: subscription.zones,
    validUntil: subscription.validUntil,
  };
}

function toIncident(incident: Incident): IncidentExportDto {
  return {
    incidentId: incident.incidentId,
    type: incident.type,
    source: incident.source,
    agencyId: incident.agencyId,
    routeId: incident.routeId,
    stopId: incident.stopId,
    description: incident.description,
    validation: incident.validation,
    startsAt: incident.startsAt,
    endsAt: incident.endsAt,
    createdAt: incident.createdAt,
  };
}

function toIncidentVote(vote: IncidentVote): IncidentVoteExportDto {
  return {
    incidentId: vote.incidentId,
    vote: vote.vote,
    createdAt: vote.createdAt,
  };
}

function toChatMessage(message: ChatMessage): ChatMessageExportDto {
  return {
    messageId: message.messageId,
    routeId: message.routeId,
    content: message.content,
    createdAt: message.createdAt,
  };
}

function toArrivalReport(report: ArrivalReport): ArrivalReportExportDto {
  return {
    reportId: report.reportId,
    routeId: report.routeId,
    stopId: report.stopId,
    directionId: report.directionId,
    tripSourceId: report.tripSourceId,
    serviceDate: report.serviceDate,
    stopSequence: report.stopSequence,
    scheduledAt: report.scheduledAt,
    observedAt: report.observedAt,
    reportedVehicleLabel: report.reportedVehicleLabel,
    status: report.status,
  };
}

function toOccupancyReport(report: OccupancyReport): OccupancyReportExportDto {
  return {
    reportId: report.reportId,
    routeId: report.routeId,
    tripSourceId: report.tripSourceId,
    serviceDate: report.serviceDate,
    vehicleId: report.vehicleId,
    stopId: report.stopId,
    level: report.level,
    reportedAt: report.reportedAt,
  };
}

// Without who wrote the content: that is someone else's data
function toContentReport(report: ContentReport): ContentReportExportDto {
  return {
    reportId: report.reportId,
    targetType: report.targetType,
    targetId: report.targetId,
    reason: report.reason,
    comment: report.comment,
    status: report.status,
    createdAt: report.createdAt,
  };
}

function toBlock(block: UserBlock): BlockExportDto {
  return {
    reason: block.reason,
    blockedAt: block.blockedAt,
    blockedUntil: block.blockedUntil,
    liftedAt: block.liftedAt,
    appeals: block.appeals.map(toAppealResponse),
  };
}

/** Gathers every personal datum of a user, for GET /me/export-data. */
@Injectable()
export class UserDataExportService {
  constructor(
    @InjectRepository(UserSettings)
    private readonly settingsRepo: Repository<UserSettings>,
    @InjectRepository(UserAvatar)
    private readonly avatarsRepo: Repository<UserAvatar>,
    @InjectRepository(UserIdentity)
    private readonly identitiesRepo: Repository<UserIdentity>,
    @InjectRepository(DeviceToken)
    private readonly devicesRepo: Repository<DeviceToken>,
    @InjectRepository(UserSubscription)
    private readonly subscriptionsRepo: Repository<UserSubscription>,
    @InjectRepository(Incident)
    private readonly incidentsRepo: Repository<Incident>,
    @InjectRepository(IncidentVote)
    private readonly votesRepo: Repository<IncidentVote>,
    @InjectRepository(ChatMessage)
    private readonly messagesRepo: Repository<ChatMessage>,
    @InjectRepository(ArrivalReport)
    private readonly arrivalReportsRepo: Repository<ArrivalReport>,
    @InjectRepository(OccupancyReport)
    private readonly occupancyReportsRepo: Repository<OccupancyReport>,
    @InjectRepository(ContentReport)
    private readonly reportsRepo: Repository<ContentReport>,
    @InjectRepository(UserBlock)
    private readonly blocksRepo: Repository<UserBlock>,
    @InjectRepository(GoogleCalendarLink)
    private readonly googleCalendarLinksRepo: Repository<GoogleCalendarLink>,
    private readonly favouriteStations: FavouriteStationsService,
    private readonly favouriteLocations: FavouriteLocationsService,
    private readonly favouriteLines: FavouriteLinesService,
    private readonly favouriteRoutes: FavouriteRoutesService,
    private readonly scheduledTrips: ScheduledTripsService,
    private readonly tripHistory: TripHistoryService,
  ) {}

  /** `user` as @AuthUser() gives it: without its password. */
  async export(user: User): Promise<UserDataExportDto> {
    const { userId } = user;
    const [
      settings,
      avatar,
      identities,
      devices,
      subscriptions,
      favouriteStations,
      favouriteLocations,
      favouriteLines,
      favouriteRoutes,
      scheduledTrips,
      tripHistory,
      googleCalendarLink,
      incidents,
      votes,
      messages,
      arrivalReports,
      occupancyReports,
      reports,
      blocks,
    ] = await Promise.all([
      this.settingsRepo.findOneBy({ userId }),
      this.avatarsRepo.findOneBy({ userId }),
      this.identitiesRepo.find({
        where: { userId },
        order: { provider: 'ASC' },
      }),
      this.devicesRepo.find({ where: { userId }, order: { createdAt: 'ASC' } }),
      this.subscriptionsRepo.find({
        where: { userId },
        order: { subscriptionId: 'ASC' },
      }),
      this.favouriteStations.findAll(userId),
      this.favouriteLocations.findAll(userId),
      this.favouriteLines.findAll(userId),
      this.favouriteRoutes.findAll(userId),
      this.scheduledTrips.findAll(userId),
      this.tripHistory.findAll(userId),
      this.googleCalendarLinksRepo.findOneBy({ userId }),
      this.incidentsRepo.find({
        where: { userId },
        order: { createdAt: 'ASC' },
      }),
      this.votesRepo.find({ where: { userId }, order: { createdAt: 'ASC' } }),
      this.messagesRepo.find({
        where: { userId },
        order: { createdAt: 'ASC' },
      }),
      this.arrivalReportsRepo.find({
        where: { userId },
        order: { observedAt: 'ASC' },
      }),
      this.occupancyReportsRepo.find({
        where: { userId },
        order: { reportedAt: 'ASC' },
      }),
      this.reportsRepo.find({
        where: { reporterId: userId },
        order: { createdAt: 'ASC' },
      }),
      this.blocksRepo.find({
        where: { userId },
        relations: { appeals: true },
        order: { blockedAt: 'ASC' },
      }),
    ]);
    return {
      exportedAt: new Date(),
      profile: toUserResponse(user),
      avatar: avatar && toAvatar(avatar),
      settings: settings && toSettings(settings),
      linkedAccounts: identities.map(toLinkedAccount),
      devices: devices.map(toDevice),
      subscriptions: subscriptions.map(toSubscription),
      favouriteStations,
      favouriteLocations,
      favouriteLines,
      favouriteRoutes,
      scheduledTrips,
      tripHistory: tripHistory.map(toTripRecord),
      googleCalendar:
        googleCalendarLink && toGoogleCalendar(googleCalendarLink),
      incidents: incidents.map(toIncident),
      incidentVotes: votes.map(toIncidentVote),
      chatMessages: messages.map(toChatMessage),
      arrivalReports: arrivalReports.map(toArrivalReport),
      occupancyReports: occupancyReports.map(toOccupancyReport),
      contentReports: reports.map(toContentReport),
      blocks: blocks.map(toBlock),
    };
  }
}
