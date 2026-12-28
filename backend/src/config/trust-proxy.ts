import type { INestApplication } from '@nestjs/common';
import type { Express } from 'express';

// How many proxies stand in front of the API. Behind one, every request comes from its address, and
// the visitor's is in X-Forwarded-For. Without a proxy that header must be ignored: anyone can send
// it and look like a new visitor each time. So the default is 0.
export function setupTrustProxy(
  app: INestApplication,
  rawHops: string | undefined = process.env.TRUST_PROXY_HOPS,
): void {
  (app.getHttpAdapter().getInstance() as Express).set('trust proxy', Number(rawHops ?? 0));
}
