import { Body, Controller, HttpCode, HttpStatus, Post, Res, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { InvitationsService } from 'src/invitations/invitations.service';
import { AuthService, Tokens } from './auth.service';
import { AcceptInvitationDto, InvitationTokenDto } from './dto/accept-invitation.dto';
import { LoginDto } from './dto/login.dto';
import {
  AcceptInvitationResponseDto,
  AuthTokensResponseDto,
  InvitationInfoDto,
} from './dto/auth-response.dto';
import { LogoutGuard } from './guards/logout.guard';
import { RateLimitGuard } from './guards/rate-limit.guard';
import { RefreshTokenGuard } from './guards/refresh-token.guard';
import { SameOriginGuard } from './guards/same-origin.guard';
import { RefreshCookie } from './refresh-cookie';
import { ACCEPT_PER_IP } from './rate-limits';
import { CurrentRefreshUser, CurrentUser } from 'src/common/decorators/current-user.decorator';
import type { JwtPayload, JwtRefreshPayload } from './interfaces/jwt-payload.interface';
import { ApiError, ApiErrors } from 'src/common/swagger/api-errors.decorator';
import { BEARER_AUTH, REFRESH_COOKIE_AUTH } from 'src/swagger/setup-swagger';

// Every route that sets or reads the refresh cookie carries SameOriginGuard.
@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly invitationsService: InvitationsService,
    private readonly refreshCookie: RefreshCookie,
  ) {}

  @UseGuards(SameOriginGuard, RateLimitGuard)
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Sign in',
    description:
      'Returns an access token and sets the refresh token as an HttpOnly cookie. Signing in replaces the previous refresh session of this user. The error text is the same for an unknown email and a wrong password.',
  })
  @ApiOkResponse({ type: AuthTokensResponseDto })
  @ApiError(400)
  @ApiError(401, 'Wrong email or password')
  @ApiError(403, 'The password is right, but the account is disabled; or a foreign Origin')
  @ApiError(429, 'More than 10 attempts in 5 minutes for one email, or 100 from one address')
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthTokensResponseDto> {
    return this.withCookie(res, await this.authService.login(dto));
  }

  // A POST with the secret in the body: a secret in the address would end up in server logs.
  @UseGuards(RateLimitGuard)
  @SkipThrottle({ email: true })
  @Post('invitation/check')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Look at an invitation',
    description: 'For the page of the link: whom it is for. Changes nothing.',
  })
  @ApiOkResponse({ type: InvitationInfoDto })
  @ApiError(400)
  @ApiError(404, 'The link is wrong, expired, used or revoked')
  @ApiError(429, 'More than 100 requests in 5 minutes from one address')
  async checkInvitation(@Body() { token }: InvitationTokenDto): Promise<InvitationInfoDto> {
    return new InvitationInfoDto(await this.invitationsService.getUsable(token));
  }

  @UseGuards(SameOriginGuard, RateLimitGuard)
  @Throttle({ ip: ACCEPT_PER_IP })
  @SkipThrottle({ email: true })
  @Post('invitation/accept')
  @ApiOperation({
    summary: 'Create an account from an invitation',
    description:
      'The email and the role come from the invitation. Signs the new user in, like ' +
      'POST /auth/login. The link works once. An admin invites with POST /invitations; the first admin comes from the seed.',
  })
  @ApiCreatedResponse({ type: AcceptInvitationResponseDto })
  @ApiError(400)
  @ApiError(403, 'A foreign Origin')
  @ApiError(404, 'The link is wrong, expired, used or revoked')
  @ApiError(409, 'A user with this email already exists')
  @ApiError(429, 'More than 20 attempts in an hour from one address')
  async acceptInvitation(
    @Body() dto: AcceptInvitationDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthTokensResponseDto> {
    return this.withCookie(res, await this.authService.acceptInvitation(dto));
  }

  @UseGuards(SameOriginGuard, LogoutGuard)
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth(BEARER_AUTH)
  @ApiCookieAuth(REFRESH_COOKIE_AUTH)
  @ApiOperation({
    summary: 'Sign out',
    description:
      'Takes the ACCESS token in the Authorization header, or the refresh cookie when that token ' +
      'is missing or expired. Ends the refresh session and removes the cookie. A cookie that is ' +
      'no longer the current one is only removed. The access token stays valid until it expires.',
  })
  // The handler returns the boolean true, which Express sends as the text "true" (text/html),
  // not as a JSON body.
  @ApiOkResponse({
    description: 'The text "true"',
    content: { 'text/html': { schema: { type: 'string', example: 'true' } } },
  })
  @ApiErrors(401)
  @ApiError(403, 'A foreign Origin')
  @ApiError(404, 'The user of the cookie no longer exists')
  async logout(
    @CurrentUser() user: JwtPayload | JwtRefreshPayload,
    @Res({ passthrough: true }) res: Response,
  ): Promise<boolean> {
    // First, so the cookie goes away whatever the answer is.
    this.refreshCookie.clear(res);
    return this.authService.logout(
      user.sub,
      'refreshToken' in user ? user.refreshToken : undefined,
    );
  }

  @UseGuards(SameOriginGuard, RefreshTokenGuard)
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth(REFRESH_COOKIE_AUTH)
  @ApiOperation({
    summary: 'Get a new access token',
    description:
      'Takes the refresh token from its cookie, not from a header or the body. The cookie is ' +
      'replaced too, and the old refresh token stops working.',
  })
  @ApiOkResponse({ type: AuthTokensResponseDto })
  @ApiError(401, 'Missing, invalid or expired refresh token')
  @ApiError(403, 'Not the current refresh token, a user who is signed out, or a foreign Origin')
  @ApiError(404, 'The user of the token no longer exists')
  async refreshTokens(
    @CurrentRefreshUser() user: JwtRefreshPayload,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthTokensResponseDto> {
    // A refusal leaves the cookie alone: another tab may have just replaced it with a new one.
    return this.withCookie(res, await this.authService.refreshTokens(user.sub, user.refreshToken));
  }

  // The refresh token leaves only as the cookie, never in the body, where scripts could read it.
  private withCookie<T extends Tokens>(res: Response, { refreshToken, ...body }: T) {
    this.refreshCookie.set(res, refreshToken);
    return body;
  }
}
