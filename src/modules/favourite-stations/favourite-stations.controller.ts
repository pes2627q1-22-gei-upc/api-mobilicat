import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Auth } from '../auth/decorators/auth.decorator';
import { AuthUser } from '../auth/decorators/auth-user.decorator';
import { CreateFavouriteStationDto } from './dto/create-favourite-station.dto';
import { FavouriteStationResponseDto } from './dto/favourite-station-response.dto';
import { UpdateFavouriteStationDto } from './dto/update-favourite-station.dto';
import { FavouriteStationsService } from './favourite-stations.service';

@ApiTags('favourite-stations')
@Controller('me/favourite-stations')
@Auth()
export class FavouriteStationsController {
  constructor(
    private readonly favouriteStationsService: FavouriteStationsService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'My frequent stations',
    description:
      'Stops and bike sharing stations the user saved as frequent, by name.',
  })
  @ApiOkResponse({ type: FavouriteStationResponseDto, isArray: true })
  findAll(
    @AuthUser('userId') userId: string,
  ): Promise<FavouriteStationResponseDto[]> {
    return this.favouriteStationsService.findAll(userId);
  }

  @Post()
  @ApiOperation({
    summary: 'Save a frequent station',
    description:
      'Saves a stop or a bike sharing station with a name and a color.',
  })
  @ApiCreatedResponse({ type: FavouriteStationResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  @ApiNotFoundResponse({ description: 'No stop or station with that id' })
  @ApiConflictResponse({ description: 'Station already saved as frequent' })
  create(
    @AuthUser('userId') userId: string,
    @Body() dto: CreateFavouriteStationDto,
  ): Promise<FavouriteStationResponseDto> {
    return this.favouriteStationsService.create(userId, dto);
  }

  @Patch(':stationId')
  @ApiOperation({
    summary: 'Edit a frequent station',
    description: 'Changes its name and/or its color.',
  })
  @ApiOkResponse({ type: FavouriteStationResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid id or body' })
  @ApiNotFoundResponse({ description: 'Station not saved as frequent' })
  update(
    @AuthUser('userId') userId: string,
    @Param('stationId', ParseUUIDPipe) stationId: string,
    @Body() dto: UpdateFavouriteStationDto,
  ): Promise<FavouriteStationResponseDto> {
    return this.favouriteStationsService.update(userId, stationId, dto);
  }

  @Delete(':stationId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a frequent station' })
  @ApiNoContentResponse({ description: 'Removed' })
  @ApiBadRequestResponse({ description: 'Invalid id' })
  @ApiNotFoundResponse({ description: 'Station not saved as frequent' })
  remove(
    @AuthUser('userId') userId: string,
    @Param('stationId', ParseUUIDPipe) stationId: string,
  ): Promise<void> {
    return this.favouriteStationsService.remove(userId, stationId);
  }
}
