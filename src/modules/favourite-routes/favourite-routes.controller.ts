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
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Auth } from '../auth/decorators/auth.decorator';
import { AuthUser } from '../auth/decorators/auth-user.decorator';
import { CreateFavouriteRouteDto } from './dto/create-favourite-route.dto';
import { FavouriteRouteResponseDto } from './dto/favourite-route-response.dto';
import { UpdateFavouriteRouteDto } from './dto/update-favourite-route.dto';
import { FavouriteRoutesService } from './favourite-routes.service';

@ApiTags('favourite-routes')
@Controller('me/favourite-routes')
@Auth()
export class FavouriteRoutesController {
  constructor(
    private readonly favouriteRoutesService: FavouriteRoutesService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'My frequent routes',
    description:
      'Routes the user saved as frequent, by name, with their stretches.',
  })
  @ApiOkResponse({ type: FavouriteRouteResponseDto, isArray: true })
  findAll(
    @AuthUser('userId') userId: string,
  ): Promise<FavouriteRouteResponseDto[]> {
    return this.favouriteRoutesService.findAll(userId);
  }

  @Post()
  @ApiOperation({
    summary: 'Save a frequent route',
    description:
      'Saves an OpenTripPlanner itinerary as a route the user makes on ' +
      'some days of the week, arriving or leaving at a given time.',
  })
  @ApiCreatedResponse({ type: FavouriteRouteResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid body or itinerary' })
  @ApiNotFoundResponse({
    description: 'A trip or stop of the itinerary is not in the database',
  })
  create(
    @AuthUser('userId') userId: string,
    @Body() dto: CreateFavouriteRouteDto,
  ): Promise<FavouriteRouteResponseDto> {
    return this.favouriteRoutesService.create(userId, dto);
  }

  @Patch(':favouriteRouteId')
  @ApiOperation({
    summary: 'Edit a frequent route',
    description: 'Changes its name, days, time and/or time preference.',
  })
  @ApiOkResponse({ type: FavouriteRouteResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid id or body' })
  @ApiNotFoundResponse({ description: 'Not a frequent route of the user' })
  update(
    @AuthUser('userId') userId: string,
    @Param('favouriteRouteId', ParseUUIDPipe) favouriteRouteId: string,
    @Body() dto: UpdateFavouriteRouteDto,
  ): Promise<FavouriteRouteResponseDto> {
    return this.favouriteRoutesService.update(userId, favouriteRouteId, dto);
  }

  @Delete(':favouriteRouteId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Remove a frequent route',
    description: 'Removes it together with its saved route.',
  })
  @ApiNoContentResponse({ description: 'Removed' })
  @ApiBadRequestResponse({ description: 'Invalid id' })
  @ApiNotFoundResponse({ description: 'Not a frequent route of the user' })
  remove(
    @AuthUser('userId') userId: string,
    @Param('favouriteRouteId', ParseUUIDPipe) favouriteRouteId: string,
  ): Promise<void> {
    return this.favouriteRoutesService.remove(userId, favouriteRouteId);
  }
}
