import { Test } from '@nestjs/testing';
import { Role } from '@prisma/client';
import { ThrottlerModule } from '@nestjs/throttler';
import { InvitationsService } from 'src/invitations/invitations.service';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import { AuthController } from './auth.controller';
import { RefreshCookie } from './refresh-cookie';
import { RATE_LIMITS } from './rate-limits';
import { AuthService, Tokens } from './auth.service';
import type { JwtPayload, JwtRefreshPayload } from './interfaces/jwt-payload.interface';

describe('AuthController', () => {
  let controller: AuthController;

  const tokens: Tokens = { accessToken: 'access', refreshToken: 'refresh' };

  const authService = {
    login: jest.fn<Promise<Tokens>, [{ email: string; password: string }]>(),
    logout: jest.fn<Promise<boolean>, [number, string?]>(),
    refreshTokens: jest.fn<Promise<Tokens>, [number, string]>(),
  };

  const cookie = { set: jest.fn(), clear: jest.fn() };
  const res = {} as Response;

  beforeEach(async () => {
    jest.clearAllMocks();

    const moduleRef = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot(RATE_LIMITS)],
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: authService },
        { provide: InvitationsService, useValue: {} },
        { provide: RefreshCookie, useValue: cookie },
        { provide: ConfigService, useValue: { get: () => undefined } },
      ],
    }).compile();

    controller = moduleRef.get(AuthController);
  });

  it('login passes the credentials to AuthService and returns its tokens', async () => {
    const dto = { email: 'user@example.com', password: 'secret' };
    authService.login.mockResolvedValue(tokens);

    await expect(controller.login(dto, res)).resolves.toEqual({ accessToken: 'access' });

    expect(authService.login).toHaveBeenCalledWith(dto);
    expect(cookie.set).toHaveBeenCalledWith(res, 'refresh');
  });

  it('logout passes the id of the authenticated user (JWT sub)', async () => {
    const user: JwtPayload = { sub: 7, email: 'user@example.com', role: Role.MANAGER };
    authService.logout.mockResolvedValue(true);

    await expect(controller.logout(user, res)).resolves.toBe(true);

    expect(authService.logout).toHaveBeenCalledWith(7, undefined);
    expect(cookie.clear).toHaveBeenCalledWith(res);
  });

  it('refresh passes the user id and the raw refresh token to AuthService', async () => {
    const user: JwtRefreshPayload = {
      sub: 7,
      email: 'user@example.com',
      role: Role.MANAGER,
      refreshToken: 'raw-refresh-token',
    };
    authService.refreshTokens.mockResolvedValue(tokens);

    await expect(controller.refreshTokens(user, res)).resolves.toEqual({ accessToken: 'access' });

    expect(authService.refreshTokens).toHaveBeenCalledWith(7, 'raw-refresh-token');
    expect(cookie.set).toHaveBeenCalledWith(res, 'refresh');
  });
});
