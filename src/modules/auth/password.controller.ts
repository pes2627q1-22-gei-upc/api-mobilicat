import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiNoContentResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { Auth } from './decorators/auth.decorator';
import { AuthUser } from './decorators/auth-user.decorator';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { PasswordDto } from './dto/password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { PasswordResetService } from './password-reset.service';

@ApiTags('auth')
@Controller('auth/password')
@ApiBadRequestResponse({ description: 'Invalid body' })
export class PasswordController {
  constructor(
    private readonly authService: AuthService,
    private readonly resetService: PasswordResetService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Auth()
  @ApiOperation({
    summary: 'Create my password',
    description:
      'For an account created with Google (`hasPassword` false on ' +
      'sign-in): from then on it can also sign in with POST /auth/login. ' +
      'It does not change a password: that is POST /auth/password/forgot.',
  })
  @ApiNoContentResponse({ description: 'Created' })
  @ApiConflictResponse({ description: 'The account already has a password' })
  create(
    @AuthUser('userId') userId: string,
    @Body() dto: PasswordDto,
  ): Promise<void> {
    return this.authService.createPassword(userId, dto.password);
  }

  @Post('forgot')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(ThrottlerGuard)
  @ApiOperation({
    summary: 'Ask for a password reset email',
    description:
      'Emails a link that opens the app to set a new password. It works ' +
      'once, for 1 hour. The answer is the same for an email without an ' +
      'account.',
  })
  @ApiNoContentResponse({ description: 'Sent, if the email has an account' })
  @ApiTooManyRequestsResponse({
    description: 'More than 1 request a minute, or 5 an hour, for this email',
  })
  @ApiServiceUnavailableResponse({ description: 'Email is not configured' })
  forgot(@Body() dto: ForgotPasswordDto): Promise<void> {
    return this.resetService.request(dto);
  }

  @Post('reset')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Set a new password with the link of the email',
    description:
      'Signs the account out on every device: the app then logs in with ' +
      'the new password.',
  })
  @ApiNoContentResponse({ description: 'Changed' })
  @ApiUnauthorizedResponse({
    description: 'Invalid, expired or already used link',
  })
  reset(@Body() dto: ResetPasswordDto): Promise<void> {
    return this.resetService.reset(dto);
  }
}
