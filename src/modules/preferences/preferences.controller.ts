import { Body, Controller, Get, Patch } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Auth } from '../auth/decorators/auth.decorator';
import { AuthUser } from '../auth/decorators/auth-user.decorator';
import { PreferencesResponseDto } from './dto/preferences-response.dto';
import { UpdatePreferencesDto } from './dto/update-preferences.dto';
import { PreferencesService } from './preferences.service';

@ApiTags('preferences')
@Controller('me/preferences')
@Auth()
export class PreferencesController {
  constructor(private readonly preferencesService: PreferencesService) {}

  @Get()
  @ApiOperation({
    summary: 'My preferences',
    description:
      'Language, notification options, travel speeds and route ' +
      'preferences. Defaults until the user changes them. GET /routes does ' +
      'not read them: the app sends them in each search.',
  })
  @ApiOkResponse({ type: PreferencesResponseDto })
  get(@AuthUser('userId') userId: string): Promise<PreferencesResponseDto> {
    return this.preferencesService.get(userId);
  }

  @Patch()
  @ApiOperation({
    summary: 'Change my preferences',
    description: 'Changes only the fields sent. Returns all the preferences.',
  })
  @ApiOkResponse({ type: PreferencesResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid or empty body' })
  update(
    @AuthUser('userId') userId: string,
    @Body() dto: UpdatePreferencesDto,
  ): Promise<PreferencesResponseDto> {
    return this.preferencesService.update(userId, dto);
  }
}
