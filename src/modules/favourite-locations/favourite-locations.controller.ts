import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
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
import { ParseCanonicalUuidPipe } from '../../common/pipes/parse-canonical-uuid.pipe';
import { Auth } from '../auth/decorators/auth.decorator';
import { AuthUser } from '../auth/decorators/auth-user.decorator';
import { CreateFavouriteLocationDto } from './dto/create-favourite-location.dto';
import { FavouriteLocationResponseDto } from './dto/favourite-location-response.dto';
import { UpdateFavouriteLocationDto } from './dto/update-favourite-location.dto';
import { FavouriteLocationsService } from './favourite-locations.service';

@ApiTags('favourite-locations')
@Controller('me/favourite-locations')
@Auth()
export class FavouriteLocationsController {
  constructor(
    private readonly favouriteLocationsService: FavouriteLocationsService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'My favourite locations',
    description:
      'Points on the map (home, work…) the user saved with a name and a ' +
      'color, by name. Saved stations are in /me/favourite-stations.',
  })
  @ApiOkResponse({ type: FavouriteLocationResponseDto, isArray: true })
  findAll(
    @AuthUser('userId') userId: string,
  ): Promise<FavouriteLocationResponseDto[]> {
    return this.favouriteLocationsService.findAll(userId);
  }

  @Post()
  @ApiOperation({
    summary: 'Save a favourite location',
    description:
      'Saves a point inside the service area with a name and a color.\n\n' +
      'The very same point (exact coordinates) cannot be saved twice by a ' +
      'user. It is not checked against stations: it may match a favourite ' +
      'station. Recommended for clients: ' +
      'before saving, look for stops near the point with ' +
      '`GET /stops?lat=&lon=&radius=` (and bike stations from ' +
      '`GET /stations`), and if one is close, ask the user whether they ' +
      'would rather save it with `POST /me/favourite-stations`.',
  })
  @ApiCreatedResponse({ type: FavouriteLocationResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  @ApiConflictResponse({ description: 'Point already saved' })
  create(
    @AuthUser('userId') userId: string,
    @Body() dto: CreateFavouriteLocationDto,
  ): Promise<FavouriteLocationResponseDto> {
    return this.favouriteLocationsService.create(userId, dto);
  }

  @Patch(':favouriteLocationId')
  @ApiOperation({
    summary: 'Edit a favourite location',
    description: 'Changes its name, its color and/or its point (lat + lon).',
  })
  @ApiOkResponse({ type: FavouriteLocationResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid id or body' })
  @ApiNotFoundResponse({ description: 'No such favourite location' })
  @ApiConflictResponse({ description: 'Moved onto a point already saved' })
  update(
    @AuthUser('userId') userId: string,
    @Param('favouriteLocationId', ParseCanonicalUuidPipe)
    favouriteLocationId: string,
    @Body() dto: UpdateFavouriteLocationDto,
  ): Promise<FavouriteLocationResponseDto> {
    return this.favouriteLocationsService.update(
      userId,
      favouriteLocationId,
      dto,
    );
  }

  @Delete(':favouriteLocationId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a favourite location' })
  @ApiNoContentResponse({ description: 'Removed' })
  @ApiBadRequestResponse({ description: 'Invalid id' })
  @ApiNotFoundResponse({ description: 'No such favourite location' })
  remove(
    @AuthUser('userId') userId: string,
    @Param('favouriteLocationId', ParseCanonicalUuidPipe)
    favouriteLocationId: string,
  ): Promise<void> {
    return this.favouriteLocationsService.remove(userId, favouriteLocationId);
  }
}
