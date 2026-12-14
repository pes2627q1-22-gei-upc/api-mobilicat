import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserSettings } from '../../database/entities/user/user-settings.entity';
import { User } from '../../database/entities/user/user.entity';
import { AllowedTransitMode } from '../routes/enums/allowed-transit-mode.enum';
import { RoutingPreference } from '../routes/enums/routing-preference.enum';
import { PreferencesResponseDto } from './dto/preferences-response.dto';
import { UpdatePreferencesDto } from './dto/update-preferences.dto';
import { Language } from './enums/language.enum';

type Settings = Pick<
  UserSettings,
  | 'language'
  | 'vibrateOnArrival'
  | 'notifyIncidents'
  | 'notifyDeparture'
  | 'departureNotice'
  | 'recommendationsEnabled'
  | 'routingPreference'
  | 'transitModes'
  | 'wheelchair'
  | 'useOwnBike'
  | 'useBikeShare'
>;

export const DEFAULT_SETTINGS: Settings = {
  language: Language.CA,
  vibrateOnArrival: false,
  notifyIncidents: true,
  notifyDeparture: true,
  departureNotice: 10,
  recommendationsEnabled: true,
  routingPreference: RoutingPreference.FASTEST,
  transitModes: Object.values(AllowedTransitMode),
  wheelchair: false,
  useOwnBike: false,
  useBikeShare: false,
};

const SETTINGS_FIELDS = Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[];
const USER_FIELDS = ['walkingSpeed', 'bikingSpeed'] as const;

function pick<K extends keyof UpdatePreferencesDto>(
  dto: UpdatePreferencesDto,
  fields: readonly K[],
): Partial<Pick<UpdatePreferencesDto, K>> {
  const picked: Partial<Pick<UpdatePreferencesDto, K>> = {};
  for (const field of fields) {
    if (dto[field] !== undefined) {
      picked[field] = dto[field];
    }
  }
  return picked;
}

@Injectable()
export class PreferencesService {
  constructor(
    @InjectRepository(User) private readonly usersRepo: Repository<User>,
  ) {}

  async get(userId: string): Promise<PreferencesResponseDto> {
    const user = await this.usersRepo.findOne({
      where: { userId },
      relations: { settings: true },
    });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }
    const settings = user.settings ?? DEFAULT_SETTINGS;
    return {
      language: settings.language as Language,
      vibrateOnArrival: settings.vibrateOnArrival,
      notifyIncidents: settings.notifyIncidents,
      notifyDeparture: settings.notifyDeparture,
      departureNotice: settings.departureNotice,
      recommendationsEnabled: settings.recommendationsEnabled,
      walkingSpeed: user.walkingSpeed,
      bikingSpeed: user.bikingSpeed,
      routingPreference: settings.routingPreference,
      transitModes: settings.transitModes,
      wheelchair: settings.wheelchair,
      useOwnBike: settings.useOwnBike,
      useBikeShare: settings.useBikeShare,
    };
  }

  async update(
    userId: string,
    dto: UpdatePreferencesDto,
  ): Promise<PreferencesResponseDto> {
    const settings = pick(dto, SETTINGS_FIELDS);
    const speeds = pick(dto, USER_FIELDS);
    if (!Object.keys(settings).length && !Object.keys(speeds).length) {
      throw new BadRequestException('No preference to change');
    }
    await this.usersRepo.manager.transaction(async (manager) => {
      if (Object.keys(settings).length) {
        await manager.upsert(UserSettings, { userId, ...settings }, ['userId']);
      }
      if (Object.keys(speeds).length) {
        await manager.update(User, { userId }, speeds);
      }
    });
    return this.get(userId);
  }
}
