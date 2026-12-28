import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

// The Authorization header wins over the cookie: a client that sends it chose that token.
@Injectable()
export class RefreshTokenGuard extends AuthGuard(['jwt-refresh', 'jwt-refresh-cookie']) {}
