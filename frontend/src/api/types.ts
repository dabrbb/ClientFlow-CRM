import type { ErrorResponseDto } from '@/api/schema';

// Thin aliases over the generated OpenAPI types (src/api/schema.ts, regenerated with
// `npm run api:types`). Feature code imports from here or straight from the schema; typed
// per-endpoint helpers arrive with the first feature that needs them.
export type { components, paths } from '@/api/schema';

// The body the backend's AllExceptionsFilter sends for every error.
export type ErrorBody = ErrorResponseDto;
