import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

// The access token, or the refresh cookie when the access token is missing or has expired: signing
// out must not need a new session first.
@Injectable()
export class LogoutGuard extends AuthGuard(['jwt', 'jwt-refresh-cookie']) {}
