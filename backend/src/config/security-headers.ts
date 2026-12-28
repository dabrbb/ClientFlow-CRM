import type { INestApplication } from '@nestjs/common';
import helmet from 'helmet';

// Helmet's defaults without the two headers that only make sense over HTTPS, which the API itself
// does not speak: with `upgrade-insecure-requests` a browser would load the Swagger page's files
// over HTTPS and fail, and Strict-Transport-Security belongs to whatever terminates HTTPS.
// Call it before the other setup functions: only what is registered later gets the headers.
export function setupSecurityHeaders(app: INestApplication): void {
  app.use(
    helmet({
      contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } },
      strictTransportSecurity: false,
    }),
  );
}
