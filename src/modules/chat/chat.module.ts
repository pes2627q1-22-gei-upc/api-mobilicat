import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ChatMessage } from '../../database/entities/community/chat-message.entity';
import { Route } from '../../database/entities/gtfs/route.entity';
import { ModerationModule } from '../moderation/moderation.module';
import { ChatRateLimiter } from './chat-rate-limiter';
import { ChatController } from './chat.controller';
import { ChatGateway } from './chat.gateway';
import { ChatService } from './chat.service';

@Module({
  imports: [TypeOrmModule.forFeature([ChatMessage, Route]), ModerationModule],
  controllers: [ChatController],
  providers: [ChatService, ChatRateLimiter, ChatGateway],
  exports: [ChatGateway],
})
export class ChatModule {}
