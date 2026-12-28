import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { UsersService } from 'src/users/users.service';
import { JwtPayload } from '../interfaces/jwt-payload.interface';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    private readonly usersService: UsersService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),

      ignoreExpiration: false,

      secretOrKey: configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
    });
  }

  // One read by primary key on every request, so disabling a user or changing a role works at once
  // and not when the token expires.
  async validate({ sub }: JwtPayload): Promise<JwtPayload> {
    const identity = await this.usersService.getActiveIdentity(sub);

    if (!identity) {
      throw new UnauthorizedException();
    }

    return { sub, ...identity };
  }
}
