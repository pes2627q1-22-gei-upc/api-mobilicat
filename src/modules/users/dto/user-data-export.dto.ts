import { ApiProperty } from '@nestjs/swagger';
import {
  TArrivalReportStatus,
  TDataSource,
  TFrequentPlace,
  TIdentityProvider,
  TIncident,
  TIncidentValidation,
  TIncidentVote,
  TOccupancyLevel,
  TPlatform,
  TReportReason,
  TReportStatus,
  TReportTarget,
  TimePreference,
  TSubscription,
  TTripKind,
} from '../../../database/enums';
import { UserResponseDto } from '../../auth/dto/user-response.dto';
import { FavouriteLineResponseDto } from '../../favourite-lines/dto/favourite-line-response.dto';
import { FavouriteLocationResponseDto } from '../../favourite-locations/dto/favourite-location-response.dto';
import { FavouriteRouteResponseDto } from '../../favourite-routes/dto/favourite-route-response.dto';
import { FavouriteStationResponseDto } from '../../favourite-stations/dto/favourite-station-response.dto';
import { AllowedTransitMode } from '../../routes/enums/allowed-transit-mode.enum';
import { RoutingPreference } from '../../routes/enums/routing-preference.enum';
import { ScheduledTripResponseDto } from '../../scheduled-trips/dto/scheduled-trip-response.dto';
import { BlockAppealResponseDto } from '../../moderation/dto/moderation-status-response.dto';

export class SettingsExportDto {
  @ApiProperty({ example: 'ca' })
  language: string;

  @ApiProperty()
  vibrateOnArrival: boolean;

  @ApiProperty()
  notifyIncidents: boolean;

  @ApiProperty()
  notifyDeparture: boolean;

  @ApiProperty({
    type: 'integer',
    description: 'Minutes before departure to notify',
  })
  departureNotice: number;

  @ApiProperty()
  recommendationsEnabled: boolean;

  @ApiProperty({ enum: RoutingPreference, enumName: 'RoutingPreference' })
  routingPreference: RoutingPreference;

  @ApiProperty({
    enum: AllowedTransitMode,
    enumName: 'AllowedTransitMode',
    isArray: true,
  })
  transitModes: AllowedTransitMode[];

  @ApiProperty()
  wheelchair: boolean;

  @ApiProperty()
  useOwnBike: boolean;

  @ApiProperty()
  useBikeShare: boolean;
}

export class TripRecordExportDto {
  @ApiProperty({ enum: TTripKind, enumName: 'TripKind' })
  kind: TTripKind;

  @ApiProperty({ example: 'Casa' })
  originName: string;

  @ApiProperty()
  originLat: number;

  @ApiProperty()
  originLon: number;

  @ApiProperty({ example: 'Feina' })
  destinationName: string;

  @ApiProperty({ enum: TFrequentPlace, enumName: 'FrequentPlaceType' })
  destinationType: TFrequentPlace;

  @ApiProperty()
  destinationLat: number;

  @ApiProperty()
  destinationLon: number;

  @ApiProperty({ enum: TimePreference, enumName: 'TimePreference' })
  timeMode: TimePreference;

  @ApiProperty({ format: 'date-time' })
  plannedAt: Date;

  @ApiProperty({ format: 'date-time' })
  createdAt: Date;
}

export class AvatarExportDto {
  @ApiProperty({ example: 'image/jpeg' })
  contentType: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt: Date;

  @ApiProperty({ format: 'byte', description: 'The image, in base64' })
  data: string;
}

export class LinkedAccountExportDto {
  @ApiProperty({ enum: TIdentityProvider, enumName: 'TIdentityProvider' })
  provider: TIdentityProvider;

  @ApiProperty({ description: "The provider's id of the account (`sub`)" })
  subject: string;
}

export class GoogleCalendarExportDto {
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Email of the Google account',
  })
  account: string | null;

  @ApiProperty({ format: 'date-time' })
  connectedAt: Date;
}

export class DeviceExportDto {
  @ApiProperty({ enum: TPlatform, enumName: 'TPlatform' })
  platform: TPlatform;

  @ApiProperty({ format: 'date-time' })
  createdAt: Date;

  @ApiProperty({ format: 'date-time' })
  lastSeenAt: Date;
}

export class SubscriptionExportDto {
  @ApiProperty({ format: 'uuid' })
  subscriptionId: string;

  @ApiProperty({ format: 'uuid', nullable: true, type: String })
  agencyId: string | null;

  @ApiProperty({ enum: TSubscription, enumName: 'TSubscription' })
  type: TSubscription;

  @ApiProperty({ type: 'integer', nullable: true, description: 'Fare zones' })
  zones: number | null;

  @ApiProperty({ format: 'date', nullable: true, type: String })
  validUntil: string | null;
}

export class IncidentExportDto {
  @ApiProperty({ format: 'uuid' })
  incidentId: string;

  @ApiProperty({ enum: TIncident, enumName: 'TIncident' })
  type: TIncident;

  @ApiProperty({ enum: TDataSource, enumName: 'TDataSource' })
  source: TDataSource;

  @ApiProperty({ format: 'uuid', nullable: true, type: String })
  agencyId: string | null;

  @ApiProperty({ format: 'uuid', nullable: true, type: String })
  routeId: string | null;

  @ApiProperty({ format: 'uuid', nullable: true, type: String })
  stopId: string | null;

  @ApiProperty()
  description: string;

  @ApiProperty({ enum: TIncidentValidation, enumName: 'TIncidentValidation' })
  validation: TIncidentValidation;

  @ApiProperty({ format: 'date-time' })
  startsAt: Date;

  @ApiProperty({ format: 'date-time', nullable: true, type: Date })
  endsAt: Date | null;

  @ApiProperty({ format: 'date-time' })
  createdAt: Date;
}

export class IncidentVoteExportDto {
  @ApiProperty({ format: 'uuid' })
  incidentId: string;

  @ApiProperty({ enum: TIncidentVote, enumName: 'TIncidentVote' })
  vote: TIncidentVote;

  @ApiProperty({ format: 'date-time' })
  createdAt: Date;
}

export class ChatMessageExportDto {
  @ApiProperty({ format: 'uuid' })
  messageId: string;

  @ApiProperty({ format: 'uuid', description: 'The chat of this line' })
  routeId: string;

  @ApiProperty()
  content: string;

  @ApiProperty({ format: 'date-time' })
  createdAt: Date;
}

export class ArrivalReportExportDto {
  @ApiProperty({ format: 'uuid' })
  reportId: string;

  @ApiProperty({ format: 'uuid' })
  routeId: string;

  @ApiProperty({ format: 'uuid' })
  stopId: string;

  @ApiProperty({ type: Boolean, nullable: true })
  directionId: boolean | null;

  @ApiProperty({ description: 'trip_id of the matched trip in the GTFS feed' })
  tripSourceId: string;

  @ApiProperty({ format: 'date' })
  serviceDate: string;

  @ApiProperty({ type: 'integer' })
  stopSequence: number;

  @ApiProperty({ format: 'date-time' })
  scheduledAt: Date;

  @ApiProperty({ format: 'date-time' })
  observedAt: Date;

  @ApiProperty({ type: String, nullable: true })
  reportedVehicleLabel: string | null;

  @ApiProperty({ enum: TArrivalReportStatus, enumName: 'TArrivalReportStatus' })
  status: TArrivalReportStatus;
}

export class OccupancyReportExportDto {
  @ApiProperty({ format: 'uuid' })
  reportId: string;

  @ApiProperty({ format: 'uuid' })
  routeId: string;

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'trip_id of the trip in the GTFS feed; null if the report is about ' +
      'the line',
  })
  tripSourceId: string | null;

  @ApiProperty({ type: String, format: 'date', nullable: true })
  serviceDate: string | null;

  @ApiProperty({ type: String, nullable: true })
  vehicleId: string | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  stopId: string | null;

  @ApiProperty({ enum: TOccupancyLevel, enumName: 'TOccupancyLevel' })
  level: TOccupancyLevel;

  @ApiProperty({ format: 'date-time' })
  reportedAt: Date;
}

export class ContentReportExportDto {
  @ApiProperty({ format: 'uuid' })
  reportId: string;

  @ApiProperty({ enum: TReportTarget, enumName: 'TReportTarget' })
  targetType: TReportTarget;

  @ApiProperty({ format: 'uuid' })
  targetId: string;

  @ApiProperty({ enum: TReportReason, enumName: 'TReportReason' })
  reason: TReportReason;

  @ApiProperty({ type: String, nullable: true })
  comment: string | null;

  @ApiProperty({ enum: TReportStatus, enumName: 'TReportStatus' })
  status: TReportStatus;

  @ApiProperty({ format: 'date-time' })
  createdAt: Date;
}

export class BlockExportDto {
  @ApiProperty({ type: String, nullable: true })
  reason: string | null;

  @ApiProperty({ format: 'date-time' })
  blockedAt: Date;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  blockedUntil: Date | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  liftedAt: Date | null;

  @ApiProperty({ type: BlockAppealResponseDto, isArray: true })
  appeals: BlockAppealResponseDto[];
}

/**
 * Every personal datum we keep about a user. Passwords, refresh tokens and
 * push notification tokens are left out: they are credentials.
 */
export class UserDataExportDto {
  @ApiProperty({ format: 'date-time' })
  exportedAt: Date;

  @ApiProperty({ type: UserResponseDto })
  profile: UserResponseDto;

  @ApiProperty({
    type: AvatarExportDto,
    nullable: true,
    description: 'The profile picture; null if the user has none',
  })
  avatar: AvatarExportDto | null;

  @ApiProperty({
    type: SettingsExportDto,
    nullable: true,
    description: 'null while the user keeps the default settings',
  })
  settings: SettingsExportDto | null;

  @ApiProperty({
    type: LinkedAccountExportDto,
    isArray: true,
    description: 'External accounts the user signs in with (Google)',
  })
  linkedAccounts: LinkedAccountExportDto[];

  @ApiProperty({
    type: DeviceExportDto,
    isArray: true,
    description: 'Devices registered for push notifications',
  })
  devices: DeviceExportDto[];

  @ApiProperty({ type: SubscriptionExportDto, isArray: true })
  subscriptions: SubscriptionExportDto[];

  @ApiProperty({ type: FavouriteStationResponseDto, isArray: true })
  favouriteStations: FavouriteStationResponseDto[];

  @ApiProperty({ type: FavouriteLocationResponseDto, isArray: true })
  favouriteLocations: FavouriteLocationResponseDto[];

  @ApiProperty({ type: FavouriteLineResponseDto, isArray: true })
  favouriteLines: FavouriteLineResponseDto[];

  @ApiProperty({ type: FavouriteRouteResponseDto, isArray: true })
  favouriteRoutes: FavouriteRouteResponseDto[];

  @ApiProperty({ type: ScheduledTripResponseDto, isArray: true })
  scheduledTrips: ScheduledTripResponseDto[];

  @ApiProperty({
    type: TripRecordExportDto,
    isArray: true,
    description: 'Trips the user searched or started in the last weeks',
  })
  tripHistory: TripRecordExportDto[];

  @ApiProperty({
    type: GoogleCalendarExportDto,
    nullable: true,
    description: 'Google Calendar connected. Null without one',
  })
  googleCalendar: GoogleCalendarExportDto | null;

  @ApiProperty({
    type: IncidentExportDto,
    isArray: true,
    description: 'Incidents the user reported',
  })
  incidents: IncidentExportDto[];

  @ApiProperty({
    type: IncidentVoteExportDto,
    isArray: true,
    description: 'Votes the user gave to incidents of others',
  })
  incidentVotes: IncidentVoteExportDto[];

  @ApiProperty({
    type: ChatMessageExportDto,
    isArray: true,
    description: 'Messages the user wrote',
  })
  chatMessages: ChatMessageExportDto[];

  @ApiProperty({
    type: ArrivalReportExportDto,
    isArray: true,
    description: 'Arrivals the user reported',
  })
  arrivalReports: ArrivalReportExportDto[];

  @ApiProperty({
    type: OccupancyReportExportDto,
    isArray: true,
    description: 'Occupancy of vehicles and lines the user reported',
  })
  occupancyReports: OccupancyReportExportDto[];

  @ApiProperty({
    type: ContentReportExportDto,
    isArray: true,
    description: 'Content of other users that the user reported',
  })
  contentReports: ContentReportExportDto[];

  @ApiProperty({
    type: BlockExportDto,
    isArray: true,
    description: 'Blocks of the account, with the requests to lift them',
  })
  blocks: BlockExportDto[];
}
