import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { InvitationsModule } from 'src/invitations/invitations.module';
import { UsersModule } from 'src/users/users.module';
import { ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from 'src/prisma/prisma.module';
import { JwtStrategy } from './strategies/jwt.strategy';
import { RefreshTokenStrategy } from './strategies/refresh-token.strategy';
import { RefreshCookieStrategy } from './strategies/refresh-cookie.strategy';
import { RefreshCookie } from './refresh-cookie';
import { RATE_LIMITS } from './rate-limits';

@Module({
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy, RefreshTokenStrategy, RefreshCookieStrategy, RefreshCookie],
  imports: [
    UsersModule,
    InvitationsModule,
    PrismaModule,
    ConfigModule,
    ThrottlerModule.forRoot(RATE_LIMITS),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow('JWT_ACCESS_SECRET'),
        signOptions: { expiresIn: config.getOrThrow('JWT_ACCESS_EXPIRES') },
      }),
    }),
  ],
})
export class AuthModule {}
