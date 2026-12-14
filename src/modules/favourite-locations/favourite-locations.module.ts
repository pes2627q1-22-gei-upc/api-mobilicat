import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FavouriteLocation } from '../../database/entities/user/favourite-location.entity';
import { FavouriteLocationsController } from './favourite-locations.controller';
import { FavouriteLocationsService } from './favourite-locations.service';

@Module({
  imports: [TypeOrmModule.forFeature([FavouriteLocation])],
  controllers: [FavouriteLocationsController],
  providers: [FavouriteLocationsService],
  exports: [FavouriteLocationsService],
})
export class FavouriteLocationsModule {}
