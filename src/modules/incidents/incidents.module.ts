import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IncidentVote } from '../../database/entities/community/incident-vote.entity';
import { Incident } from '../../database/entities/community/incident.entity';
import { Route } from '../../database/entities/gtfs/route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { ModerationModule } from '../moderation/moderation.module';
import { IncidentVotesService } from './incident-votes.service';
import { IncidentsController } from './incidents.controller';
import { IncidentsService } from './incidents.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Incident, IncidentVote, Route, Stop]),
    ModerationModule,
  ],
  controllers: [IncidentsController],
  providers: [IncidentsService, IncidentVotesService],
})
export class IncidentsModule {}
