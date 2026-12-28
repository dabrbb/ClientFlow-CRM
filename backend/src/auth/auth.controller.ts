import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { AuthService, Tokens } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { AuthTokensResponseDto, RegisterResponseDto } from './dto/auth-response.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RateLimitGuard } from './guards/rate-limit.guard';
import { RefreshTokenGuard } from './guards/refresh-token.guard';
import { REGISTER_PER_IP } from './rate-limits';
import { CurrentRefreshUser, CurrentUser } from 'src/common/decorators/current-user.decorator';
import type { JwtPayload, JwtRefreshPayload } from './interfaces/jwt-payload.interface';
import { ApiError, ApiErrors } from 'src/common/swagger/api-errors.decorator';
import { BEARER_AUTH, REFRESH_BEARER_AUTH } from 'src/swagger/setup-swagger';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @UseGuards(RateLimitGuard)
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Sign in',
    description:
      'Returns an access token and a refresh token. Signing in replaces the previous refresh ' +
      'session of this user. The error text is the same for an unknown email and a wrong password.',
  })
  @ApiOkResponse({ type: AuthTokensResponseDto })
  @ApiError(400)
  @ApiError(401, 'Wrong email or password')
  @ApiError(403, 'The password is right, but the account is disabled')
  @ApiError(429, 'More than 10 attempts in 5 minutes for one email, or 100 from one address')
  async login(@Body() dto: LoginDto): Promise<Tokens> {
    return this.authService.login(dto);
  }

  @UseGuards(RateLimitGuard)
  @Throttle({ ip: REGISTER_PER_IP })
  @SkipThrottle({ email: true })
  @Post('register')
  @ApiOperation({
    summary: 'Register a new user',
    description:
      'Creates a user with the MANAGER role and signs them in. There is no API to create an ' +
      'admin: an admin is promoted directly in the database.',
  })
  @ApiCreatedResponse({ type: RegisterResponseDto })
  @ApiError(400)
  @ApiError(409, 'A user with this email already exists (also when two requests race)')
  @ApiError(429, 'More than 20 registrations in an hour from one address')
  async register(@Body() dto: RegisterDto): Promise<Tokens> {
    return this.authService.register(dto);
  }

  @UseGuards(JwtAuthGuard)
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth(BEARER_AUTH)
  @ApiOperation({
    summary: 'Sign out',
    description:
      'Takes the ACCESS token in the Authorization header and ends the refresh session: the ' +
      'stored refresh token stops working. The access token itself stays valid until it expires.',
  })
  // The handler returns the boolean true, which Express sends as the text "true" (text/html),
  // not as a JSON body.
  @ApiOkResponse({
    description: 'The text "true"',
    content: { 'text/html': { schema: { type: 'string', example: 'true' } } },
  })
  @ApiErrors(401)
  async logout(@CurrentUser() user: JwtPayload): Promise<boolean> {
    return this.authService.logout(user.sub);
  }

  @UseGuards(RefreshTokenGuard)
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth(REFRESH_BEARER_AUTH)
  @ApiOperation({
    summary: 'Get a new pair of tokens',
    description:
      'Takes the REFRESH token (not the access token) in the Authorization header. Both tokens ' +
      'are replaced, and the old refresh token stops working.',
  })
  @ApiOkResponse({ type: AuthTokensResponseDto })
  @ApiError(401, 'Missing, invalid or expired refresh token')
  @ApiError(403, 'The refresh token is not the current one, or the user is signed out')
  @ApiError(404, 'The user of the token no longer exists')
  async refreshTokens(@CurrentRefreshUser() user: JwtRefreshPayload): Promise<Tokens> {
    return this.authService.refreshTokens(user.sub, user.refreshToken);
  }
}
