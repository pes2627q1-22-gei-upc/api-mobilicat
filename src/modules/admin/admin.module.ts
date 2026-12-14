import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BlockAppeal } from '../../database/entities/community/block-appeal.entity';
import { ChatMessage } from '../../database/entities/community/chat-message.entity';
import { ContentReport } from '../../database/entities/community/content-report.entity';
import { Incident } from '../../database/entities/community/incident.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { User } from '../../database/entities/user/user.entity';
import { ChatModule } from '../chat/chat.module';
import { ModerationModule } from '../moderation/moderation.module';
import { AdminIncidentsService } from './admin-incidents.service';
import { AdminReportsService } from './admin-reports.service';
import { AdminUsersService } from './admin-users.service';
import { AdminController } from './admin.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      ContentReport,
      BlockAppeal,
      ChatMessage,
      Incident,
      Stop,
    ]),
    ModerationModule,
    // Its gateway takes the removed messages out of the open chats
    ChatModule,
  ],
  controllers: [AdminController],
  providers: [AdminReportsService, AdminUsersService, AdminIncidentsService],
})
export class AdminModule {}
