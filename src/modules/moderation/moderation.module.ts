import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BlockAppeal } from '../../database/entities/community/block-appeal.entity';
import { ChatMessage } from '../../database/entities/community/chat-message.entity';
import { ContentReport } from '../../database/entities/community/content-report.entity';
import { Incident } from '../../database/entities/community/incident.entity';
import { UserBlock } from '../../database/entities/community/user-block.entity';
import { BlocksService } from './blocks.service';
import { ModerationController } from './moderation.controller';
import { ReportsService } from './reports.service';

// The modules that use @AuthParticipant() import this one
@Module({
  imports: [
    TypeOrmModule.forFeature([
      ContentReport,
      UserBlock,
      BlockAppeal,
      ChatMessage,
      Incident,
    ]),
  ],
  controllers: [ModerationController],
  providers: [ReportsService, BlocksService],
  exports: [BlocksService],
})
export class ModerationModule {}
