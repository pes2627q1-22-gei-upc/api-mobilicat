import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { validateEnv } from './config/env.validation';
import { DatabaseModule } from './database/database.module';
import { ActiveRouteModule } from './modules/active-route/active-route.module';
import { AdminModule } from './modules/admin/admin.module';
import { ArrivalReportsModule } from './modules/arrival-reports/arrival-reports.module';
import { AuthModule } from './modules/auth/auth.module';
import { ChatModule } from './modules/chat/chat.module';
import { DelaysModule } from './modules/delays/delays.module';
import { DepartureAdviceModule } from './modules/departure-advice/departure-advice.module';
import { DeparturesModule } from './modules/departures/departures.module';
import { FavouriteLinesModule } from './modules/favourite-lines/favourite-lines.module';
import { FavouriteLocationsModule } from './modules/favourite-locations/favourite-locations.module';
import { FavouriteRoutesModule } from './modules/favourite-routes/favourite-routes.module';
import { FavouriteStationsModule } from './modules/favourite-stations/favourite-stations.module';
import { GeocodingModule } from './modules/geocoding/geocoding.module';
import { HandlersModule } from './modules/handlers/handlers.module';
import { HealthModule } from './modules/health/health.module';
import { IncidentsModule } from './modules/incidents/incidents.module';
import { JourneysModule } from './modules/journeys/journeys.module';
import { LinesModule } from './modules/lines/lines.module';
import { LiveModule } from './modules/live/live.module';
import { ModerationModule } from './modules/moderation/moderation.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { OccupancyModule } from './modules/occupancy/occupancy.module';
import { PathsModule } from './modules/paths/paths.module';
import { PreferencesModule } from './modules/preferences/preferences.module';
import { ProvidersModule } from './modules/providers/providers.module';
import { RecommendationsModule } from './modules/recommendations/recommendations.module';
import { RoutesModule } from './modules/routes/routes.module';
import { GoogleCalendarModule } from './modules/google-calendar/google-calendar.module';
import { ScheduledTripsModule } from './modules/scheduled-trips/scheduled-trips.module';
import { StationsModule } from './modules/stations/stations.module';
import { StopsModule } from './modules/stops/stops.module';
import { SyncModule } from './modules/sync/sync.module';
import { SystemModule } from './modules/system/system.module';
import { TmbRealtimeModule } from './modules/tmb-realtime/tmb-realtime.module';
import { TramRealtimeModule } from './modules/tram-realtime/tram-realtime.module';
import { TripHistoryModule } from './modules/trip-history/trip-history.module';
import { TripsModule } from './modules/trips/trips.module';
import { UsersModule } from './modules/users/users.module';
import { VehiclesModule } from './modules/vehicles/vehicles.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validate: validateEnv,
    }),
    ScheduleModule.forRoot(),
    DatabaseModule,
    AuthModule,
    UsersModule,
    HealthModule,
    SystemModule,
    ProvidersModule,
    HandlersModule,
    LinesModule,
    StopsModule,
    TripsModule,
    PathsModule,
    StationsModule,
    FavouriteStationsModule,
    FavouriteRoutesModule,
    ScheduledTripsModule,
    GoogleCalendarModule,
    PreferencesModule,
    FavouriteLinesModule,
    FavouriteLocationsModule,
    NotificationsModule,
    ModerationModule,
    IncidentsModule,
    ChatModule,
    AdminModule,
    VehiclesModule,
    LiveModule,
    DeparturesModule,
    DelaysModule,
    JourneysModule,
    RoutesModule,
    DepartureAdviceModule,
    ActiveRouteModule,
    TripHistoryModule,
    RecommendationsModule,
    GeocodingModule,
    TmbRealtimeModule,
    TramRealtimeModule,
    ArrivalReportsModule,
    OccupancyModule,
    SyncModule,
  ],
})
export class AppModule {}
