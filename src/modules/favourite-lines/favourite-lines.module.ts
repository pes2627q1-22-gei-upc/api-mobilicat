import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Route } from '../../database/entities/gtfs/route.entity';
import { FavouriteLine } from '../../database/entities/user/favourite-line.entity';
import { FavouriteLinesController } from './favourite-lines.controller';
import { FavouriteLinesService } from './favourite-lines.service';

@Module({
  imports: [TypeOrmModule.forFeature([FavouriteLine, Route])],
  controllers: [FavouriteLinesController],
  providers: [FavouriteLinesService],
  exports: [FavouriteLinesService],
})
export class FavouriteLinesModule {}
