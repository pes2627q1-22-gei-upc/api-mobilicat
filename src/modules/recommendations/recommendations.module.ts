import { Module } from '@nestjs/common';
import { RoutesModule } from '../routes/routes.module';
import { TripHistoryModule } from '../trip-history/trip-history.module';
import { RecommendationsController } from './recommendations.controller';
import { RecommendationsService } from './recommendations.service';

/** The trips recommended to each user, from the ones they repeat (US #30). */
@Module({
  imports: [TripHistoryModule, RoutesModule],
  controllers: [RecommendationsController],
  providers: [RecommendationsService],
})
export class RecommendationsModule {}
