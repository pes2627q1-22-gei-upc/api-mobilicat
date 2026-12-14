import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { FavouriteRoute } from '../../database/entities/user/favourite-route.entity';
import { ScheduledTrip } from '../../database/entities/user/scheduled-trip.entity';
import { TRecurrence } from '../../database/enums';
import {
  weekdayColumns,
  weekdaysOf,
} from '../favourite-routes/itinerary.helpers';
import { GoogleCalendarService } from '../google-calendar/google-calendar.service';
import { CreateScheduledTripDto } from './dto/create-scheduled-trip.dto';
import { ScheduledTripResponseDto } from './dto/scheduled-trip-response.dto';
import { UpdateScheduledTripDto } from './dto/update-scheduled-trip.dto';

const COPIED_FIELDS = [
  'name',
  'timeMode',
  'time',
  'startDate',
  'recurrence',
  'favouriteRouteId',
  'alertMinutesBefore',
  'durationMinutes',
  'syncToGoogle',
] as const;

@Injectable()
export class ScheduledTripsService {
  constructor(
    @InjectRepository(ScheduledTrip)
    private readonly tripsRepo: Repository<ScheduledTrip>,
    @InjectRepository(FavouriteRoute)
    private readonly favouriteRoutesRepo: Repository<FavouriteRoute>,
    private readonly googleCalendar: GoogleCalendarService,
  ) {}

  async findAll(userId: string): Promise<ScheduledTripResponseDto[]> {
    const trips = await this.tripsRepo.find({
      where: { userId },
      order: { startDate: 'ASC', time: 'ASC', scheduledTripId: 'ASC' },
    });
    return trips.map(toResponse);
  }

  async create(
    userId: string,
    dto: CreateScheduledTripDto,
  ): Promise<ScheduledTripResponseDto> {
    await this.checkFavouriteRoute(userId, dto.favouriteRouteId);
    const trip = this.tripsRepo.create({ userId });
    applyChanges(trip, dto);
    const saved = await this.tripsRepo.save(trip);
    await this.googleCalendar.sync(saved);
    return toResponse(saved);
  }

  async update(
    userId: string,
    scheduledTripId: string,
    dto: UpdateScheduledTripDto,
  ): Promise<ScheduledTripResponseDto> {
    await this.checkFavouriteRoute(userId, dto.favouriteRouteId);
    const saved = await this.tripsRepo.manager.transaction(async (manager) => {
      // Locked: the weekdays are checked against the recurrence it has now
      const trip = await manager.findOne(ScheduledTrip, {
        where: { userId, scheduledTripId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!trip) throw notFound(scheduledTripId);
      applyChanges(trip, dto);
      return manager.save(trip);
    });
    // After the transaction, so that it does not wait for Google
    await this.googleCalendar.sync(saved);
    return toResponse(saved);
  }

  async remove(userId: string, scheduledTripId: string): Promise<void> {
    const trip = await this.tripsRepo.findOneBy({ userId, scheduledTripId });
    if (!trip) throw notFound(scheduledTripId);
    await this.tripsRepo.delete({ userId, scheduledTripId });
    await this.googleCalendar.removeEvent(trip);
  }

  /** 404 if it is not one of the user's: the FK alone would accept it. */
  private async checkFavouriteRoute(
    userId: string,
    favouriteRouteId: string | null | undefined,
  ): Promise<void> {
    if (favouriteRouteId == null) return;
    if (
      !(await this.favouriteRoutesRepo.existsBy({ userId, favouriteRouteId }))
    ) {
      throw new NotFoundException(`Route ${favouriteRouteId} is not frequent`);
    }
  }
}

function notFound(scheduledTripId: string): NotFoundException {
  return new NotFoundException(`Scheduled trip ${scheduledTripId} not found`);
}

/** Copies the fields sent, then checks the trip as a whole. */
function applyChanges(trip: ScheduledTrip, dto: UpdateScheduledTripDto): void {
  for (const field of COPIED_FIELDS) {
    if (dto[field] !== undefined) Object.assign(trip, { [field]: dto[field] });
  }
  if (dto.origin) {
    trip.originName = dto.origin.name;
    trip.originLat = dto.origin.lat ?? null;
    trip.originLon = dto.origin.lon ?? null;
  }
  if (dto.destination) {
    trip.destinationName = dto.destination.name;
    trip.destinationLat = dto.destination.lat ?? null;
    trip.destinationLon = dto.destination.lon ?? null;
  }
  if (trip.recurrence === TRecurrence.ONCE) {
    Object.assign(trip, weekdayColumns([]));
  } else if (dto.weekdays !== undefined) {
    Object.assign(trip, weekdayColumns(dto.weekdays ?? []));
  }
  if (trip.recurrence === TRecurrence.WEEKLY && weekdaysOf(trip).length === 0) {
    throw new BadRequestException('A WEEKLY trip needs at least one weekday');
  }
}

function toResponse(trip: ScheduledTrip): ScheduledTripResponseDto {
  return {
    id: trip.scheduledTripId,
    name: trip.name,
    origin: {
      name: trip.originName,
      lat: trip.originLat,
      lon: trip.originLon,
    },
    destination: {
      name: trip.destinationName,
      lat: trip.destinationLat,
      lon: trip.destinationLon,
    },
    timeMode: trip.timeMode,
    time: trip.time.slice(0, 5),
    startDate: trip.startDate,
    recurrence: trip.recurrence,
    weekdays: weekdaysOf(trip),
    favouriteRouteId: trip.favouriteRouteId ?? null,
    alertMinutesBefore: trip.alertMinutesBefore ?? null,
    durationMinutes: trip.durationMinutes ?? null,
    syncToGoogle: trip.syncToGoogle ?? false,
    googleEventId: trip.googleEventId ?? null,
  };
}
