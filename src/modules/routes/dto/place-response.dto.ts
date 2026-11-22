import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { GeoPointDto } from '../../../common/dto/geo-point.dto';

/** One end of a stretch: where it starts (`from`) or where it ends (`to`). */
export class PlaceResponseDto {
  @Expose()
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Passeig de Gràcia',
    description:
      'Name of the place. The stop or station name when the place is one. ' +
      'Names are as the feed gives them and are not translated. Null for ' +
      'a place that has no name: always the very first `from` and the very ' +
      'last `to` of a route (the points sent in the request), so the ' +
      'client writes its own label for them, and also any other place ' +
      'without a name, such as an intermediate point where the user ' +
      'leaves the bike',
  })
  name: string | null;

  @Expose()
  @Type(() => GeoPointDto)
  @ApiProperty({
    type: GeoPointDto,
    description: 'Location of the place, as GeoJSON `[longitude, latitude]`',
  })
  point: GeoPointDto;

  @Expose()
  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description:
      'Id of the stop in `/stops` when the place is a public transport ' +
      'stop. Null for any other place, and also when the stop is not in ' +
      'our database',
  })
  stopId: string | null;

  @Expose()
  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description:
      'Id of the docking station in `/stations` when the place is where ' +
      'the user picks up or returns a shared bike (`BIKE_SHARE`). Null for ' +
      'any other place',
  })
  stationId: string | null;

  @Expose()
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'tmb:1.2.3',
    description:
      'Id of the stop in the route planner (`stop.gtfsId`, `feedId:id`) when ' +
      'the place is a public transport stop, even if the stop is not in ' +
      'our database (`stopId` null). Null for any other place. Send it as ' +
      '`stop.gtfsId` when saving the route in `/me/favourite-routes`',
  })
  otpStopId: string | null;

  @Expose()
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'bicing:62',
    description:
      'Id of the docking station in the route planner ' +
      '(`vehicleRentalStation.stationId`) when the place is a shared bike ' +
      'station, even if it is not in our database (`stationId` null). Null ' +
      'for any other place. Send it as `vehicleRentalStation.stationId` ' +
      'when saving the route in `/me/favourite-routes`',
  })
  otpStationId: string | null;
}
