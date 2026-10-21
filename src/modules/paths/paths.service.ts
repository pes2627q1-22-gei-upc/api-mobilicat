import { Injectable, NotImplementedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Shape } from '../../database/entities/gtfs/shape.entity';
import { ProvidersService } from '../providers/providers.service';
import { PathResponseDto } from './dto/path-response.dto';

@Injectable()
export class PathsService {
  constructor(
    @InjectRepository(Shape) private readonly shapesRepo: Repository<Shape>,
    private readonly providersService: ProvidersService,
  ) {}

  /** Shapes of every agency with their geometry, grouped with groupByAgency. */
  findAll(): Promise<Record<string, PathResponseDto[]>> {
    throw new NotImplementedException();
  }

  /** Shapes of one agency (404 if it does not exist). */
  findByAgency(_agencyId: string): Promise<PathResponseDto[]> {
    throw new NotImplementedException();
  }

  /** One shape. */
  findOne(_agencyId: string, _shapeId: string): Promise<PathResponseDto> {
    throw new NotImplementedException();
  }
}
