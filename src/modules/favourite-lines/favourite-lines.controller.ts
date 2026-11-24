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
import { CreateFavouriteLineDto } from './dto/create-favourite-line.dto';
import { FavouriteLineResponseDto } from './dto/favourite-line-response.dto';
import { UpdateFavouriteLineDto } from './dto/update-favourite-line.dto';
import { FavouriteLinesService } from './favourite-lines.service';

@ApiTags('favourite-lines')
@Controller('me/favourite-lines')
@Auth()
export class FavouriteLinesController {
  constructor(private readonly favouriteLinesService: FavouriteLinesService) {}

  @Get()
  @ApiOperation({
    summary: 'My frequent lines',
    description: 'Lines the user saved as frequent, by name.',
  })
  @ApiOkResponse({ type: FavouriteLineResponseDto, isArray: true })
  findAll(
    @AuthUser('userId') userId: string,
  ): Promise<FavouriteLineResponseDto[]> {
    return this.favouriteLinesService.findAll(userId);
  }

  @Post()
  @ApiOperation({
    summary: 'Save a frequent line',
    description:
      'Saves a line with a name and a color. Without them, it takes the ' +
      'name and the color of the line.',
  })
  @ApiCreatedResponse({ type: FavouriteLineResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  @ApiNotFoundResponse({ description: 'No line with that id' })
  @ApiConflictResponse({ description: 'Line already saved as frequent' })
  create(
    @AuthUser('userId') userId: string,
    @Body() dto: CreateFavouriteLineDto,
  ): Promise<FavouriteLineResponseDto> {
    return this.favouriteLinesService.create(userId, dto);
  }

  @Patch(':routeId')
  @ApiOperation({
    summary: 'Edit a frequent line',
    description: 'Changes its name and/or its color.',
  })
  @ApiOkResponse({ type: FavouriteLineResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid id or body' })
  @ApiNotFoundResponse({ description: 'Line not saved as frequent' })
  update(
    @AuthUser('userId') userId: string,
    @Param('routeId', ParseCanonicalUuidPipe) routeId: string,
    @Body() dto: UpdateFavouriteLineDto,
  ): Promise<FavouriteLineResponseDto> {
    return this.favouriteLinesService.update(userId, routeId, dto);
  }

  @Delete(':routeId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a frequent line' })
  @ApiNoContentResponse({ description: 'Removed' })
  @ApiBadRequestResponse({ description: 'Invalid id' })
  @ApiNotFoundResponse({ description: 'Line not saved as frequent' })
  remove(
    @AuthUser('userId') userId: string,
    @Param('routeId', ParseCanonicalUuidPipe) routeId: string,
  ): Promise<void> {
    return this.favouriteLinesService.remove(userId, routeId);
  }
}
