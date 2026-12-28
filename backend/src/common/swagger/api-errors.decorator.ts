import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiResponse } from '@nestjs/swagger';
import { BEARER_AUTH } from 'src/swagger/setup-swagger';
import { ErrorResponseDto } from './error-response.dto';

export type ErrorStatus = 400 | 401 | 403 | 404 | 409 | 429 | 500;

// Default texts. They describe what the status means in this API; a route whose rule is more
// specific uses ApiError with its own text.
const DEFAULT_DESCRIPTIONS: Record<ErrorStatus, string> = {
  400: 'Invalid request: a body, query or path value failed validation',
  401: 'Missing, invalid or expired access token',
  403: 'The signed-in user does not have the required role',
  404: 'The record does not exist, or the caller is not allowed to see it',
  409: 'The request conflicts with the current state of the data',
  429: 'Too many requests; the Retry-After header says in how many seconds to try again',
  500: 'Unexpected server error; details are only in the server log',
};

// One documented error response in the shape of AllExceptionsFilter.
export function ApiError(status: ErrorStatus, description: string = DEFAULT_DESCRIPTIONS[status]) {
  return ApiResponse({ status, description, type: ErrorResponseDto });
}

// Several error responses with the default texts: @ApiErrors(400, 404).
export function ApiErrors(...statuses: ErrorStatus[]) {
  return applyDecorators(...statuses.map((status) => ApiError(status)));
}

// For a controller behind JwtAuthGuard: the Bearer scheme plus the 401 every route can return.
export function ApiAuth() {
  return applyDecorators(ApiBearerAuth(BEARER_AUTH), ApiError(401));
}
