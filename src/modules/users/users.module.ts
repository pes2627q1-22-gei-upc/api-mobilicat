import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserIdentity } from '../../database/entities/auth/user-identity.entity';
import { ArrivalObservation } from '../../database/entities/community/arrival-observation.entity';
import { ChatMessage } from '../../database/entities/community/chat-message.entity';
import { ContentReport } from '../../database/entities/community/content-report.entity';
import { IncidentVote } from '../../database/entities/community/incident-vote.entity';
import { Incident } from '../../database/entities/community/incident.entity';
import { UserBlock } from '../../database/entities/community/user-block.entity';
import { DeviceToken } from '../../database/entities/user/device-token.entity';
import { UserAvatar } from '../../database/entities/user/user-avatar.entity';
import { UserSettings } from '../../database/entities/user/user-settings.entity';
import { UserSubscription } from '../../database/entities/user/user-subscription.entity';
import { User } from '../../database/entities/user/user.entity';
import { FavouriteLinesModule } from '../favourite-lines/favourite-lines.module';
import { FavouriteLocationsModule } from '../favourite-locations/favourite-locations.module';
import { FavouriteRoutesModule } from '../favourite-routes/favourite-routes.module';
import { FavouriteStationsModule } from '../favourite-stations/favourite-stations.module';
import { MeController } from './me.controller';
import { ReputationService } from './reputation.service';
import { UserAvatarService } from './user-avatar.service';
import { UserDataExportService } from './user-data-export.service';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      UserAvatar,
      UserSettings,
      UserIdentity,
      DeviceToken,
      UserSubscription,
      Incident,
      IncidentVote,
      ChatMessage,
      ArrivalObservation,
      ContentReport,
      UserBlock,
    ]),
    // Their findAll() gives the favourites of the data export
    FavouriteStationsModule,
    FavouriteLocationsModule,
    FavouriteLinesModule,
    FavouriteRoutesModule,
  ],
  controllers: [MeController, UsersController],
  providers: [
    UsersService,
    UserAvatarService,
    UserDataExportService,
    ReputationService,
  ],
})
export class UsersModule {}
