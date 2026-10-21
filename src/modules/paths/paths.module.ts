import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Shape } from '../../database/entities/gtfs/shape.entity';
import { ProvidersModule } from '../providers/providers.module';
import { PathsController } from './paths.controller';
import { PathsService } from './paths.service';

@Module({
  imports: [TypeOrmModule.forFeature([Shape]), ProvidersModule],
  controllers: [PathsController],
  providers: [PathsService],
})
export class PathsModule {}
