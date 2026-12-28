import { ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import { AcceptInvitationDto } from './dto/accept-invitation.dto';
import { InvitationsService } from 'src/invitations/invitations.service';
import { UsersService } from 'src/users/users.service';
import * as bcrypt from 'bcryptjs';
import { Role, User } from '@prisma/client';
import { ConfigService } from '@nestjs/config';
import { LoginDto } from './dto/login.dto';
import { randomUUID } from 'node:crypto';
import { PASSWORD_HASH_COST, UNKNOWN_USER_HASH } from './password-hash';

export interface Tokens {
  accessToken: string;
  refreshToken: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly invitationsService: InvitationsService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async login(userDto: LoginDto): Promise<Tokens> {
    const user = await this.validateUser(userDto);

    const tokens = await this.generateTokens(user.id, user.email, user.role);

    await this.updateRefreshTokenHash(user.id, tokens.refreshToken);

    return tokens;
  }

  async acceptInvitation({ token, name, password }: AcceptInvitationDto) {
    // Before the slow hash: a link that does not work costs nothing.
    const invitation = await this.invitationsService.getUsable(token);
    const passwordHash = await bcrypt.hash(password, PASSWORD_HASH_COST);
    const user = await this.invitationsService.accept(invitation, { name, passwordHash });

    const tokens = await this.generateTokens(user.id, user.email, user.role);
    await this.updateRefreshTokenHash(user.id, tokens.refreshToken);

    return {
      ...tokens,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
    };
  }

  // With a refresh token the session ends only if the token is still the current one: an old cookie
  // must not sign out a newer session on another device.
  async logout(userId: number, refreshToken?: string): Promise<boolean> {
    if (refreshToken !== undefined) {
      const user = await this.usersService.getUserById(userId);
      if (!(await this.isCurrent(user, refreshToken))) return true;
    }

    await this.usersService.updateRefreshToken(userId, null);
    return true;
  }

  private async generateTokens(userId: number, email: string, role: Role): Promise<Tokens> {
    const accessPayload = {
      sub: userId,
      email,
      role,
    };

    const refreshPayload = {
      sub: userId,
      email,
      role,
      jti: randomUUID(),
    };

    const accessTokenOptions: JwtSignOptions = {
      secret: this.configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
      expiresIn: this.configService.getOrThrow<JwtSignOptions['expiresIn']>('JWT_ACCESS_EXPIRES'),
    };

    const refreshTokenOptions: JwtSignOptions = {
      secret: this.configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
      expiresIn: this.configService.getOrThrow<JwtSignOptions['expiresIn']>('JWT_REFRESH_EXPIRES'),
    };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(accessPayload, accessTokenOptions),
      this.jwtService.signAsync(refreshPayload, refreshTokenOptions),
    ]);

    return {
      accessToken,
      refreshToken,
    };
  }

  private async updateRefreshTokenHash(userId: number, refreshToken: string): Promise<void> {
    const hash = await bcrypt.hash(refreshToken.split('.')[2], 10);
    await this.usersService.updateRefreshToken(userId, hash);
  }

  private async isCurrent(user: User, refreshToken: string): Promise<boolean> {
    return (
      user.hashedRefreshToken !== null &&
      (await bcrypt.compare(refreshToken.split('.')[2], user.hashedRefreshToken))
    );
  }

  async refreshTokens(userId: number, refreshToken: string): Promise<Tokens> {
    const user = await this.usersService.getUserById(userId);
    if (user.disabledAt || !(await this.isCurrent(user, refreshToken))) {
      throw new ForbiddenException('Access denied');
    }

    const tokens = await this.generateTokens(user.id, user.email, user.role);
    await this.updateRefreshTokenHash(user.id, tokens.refreshToken);
    return tokens;
  }

  private async validateUser(userDto: LoginDto): Promise<User> {
    const user = await this.usersService.getUserByEmail(userDto.email);

    // Always one comparison, so an unknown email takes as long as a wrong password.
    const passwordEquals = await bcrypt.compare(
      userDto.password,
      user?.passwordHash ?? UNKNOWN_USER_HASH,
    );

    if (!user || !passwordEquals) {
      throw new UnauthorizedException({
        message: 'Your email or password is incorrect',
      });
    }

    // Only after the password was right, so a stranger cannot learn that the account exists.
    if (user.disabledAt) {
      throw new ForbiddenException('This account is disabled. Ask an administrator to enable it');
    }

    return user;
  }
}
