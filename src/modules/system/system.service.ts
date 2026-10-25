import { Injectable, NotImplementedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from '../../config/env.validation';
import { HandlersService } from '../handlers/handlers.service';
import { DiscoveryResponseDto } from './dto/discovery-response.dto';
import { StatusResponseDto } from './dto/status-response.dto';

@Injectable()
export class SystemService {
  constructor(
    private readonly config: ConfigService<EnvironmentVariables, true>,
    private readonly handlersService: HandlersService,
  ) {}

  /**
   * Name and version of the API and the paths of /health, /health/ready and
   * the docs (SWAGGER_PATH, only if SWAGGER_ENABLED).
   */
  getDiscovery(): DiscoveryResponseDto {
    throw new NotImplementedException();
  }

  /** HandlersService statuses, plus `ready` only if every handler is ready. */
  getStatus(): StatusResponseDto {
    throw new NotImplementedException();
  }
}
