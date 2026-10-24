import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { plainToInstance } from 'class-transformer';
import { Repository } from 'typeorm';
import { Agency } from '../../database/entities/gtfs/agency.entity';
import { ProviderResponseDto } from './dto/provider-response.dto';

@Injectable()
export class ProvidersService {
  constructor(
    @InjectRepository(Agency) private readonly agenciesRepo: Repository<Agency>,
  ) {}

  /** Every agency, keyed by agencyId. */
  async findAll(): Promise<Record<string, ProviderResponseDto>> {
    const agencies = await this.agenciesRepo.find({
      order: { agencyName: 'ASC' },
    });

    const agenciesMap = new Map<string, ProviderResponseDto>();
    for (const agency of agencies) {
      agenciesMap.set(
        agency.agencyId,
        plainToInstance(ProviderResponseDto, agency, {
          excludeExtraneousValues: true,
        }),
      );
    }
    return Object.fromEntries(agenciesMap);
  }

  /**
   * The agency, or NotFoundException. Every route with :agencyId calls it
   * first; it also gives the agencyTimezone the planning routes need.
   */
  async findOneOrFail(agencyId: string): Promise<Agency> {
    const agency = await this.agenciesRepo.findOneBy({ agencyId });
    if (!agency) throw new NotFoundException(`Agency ${agencyId} not found`);

    return agency;
  }
}
