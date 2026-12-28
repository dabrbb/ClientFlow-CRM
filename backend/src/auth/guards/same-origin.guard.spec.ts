import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SameOriginGuard } from './same-origin.guard';

describe('SameOriginGuard', () => {
  const allows = (origin: string | undefined, host = 'crm.example.com', corsOrigin?: string) => {
    const guard = new SameOriginGuard({ get: () => corsOrigin } as unknown as ConfigService);
    const request = { headers: { origin, host } };
    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;
    return () => guard.canActivate(context);
  };

  it.each([
    ['the same address', 'https://crm.example.com', 'crm.example.com'],
    ['the same address behind a proxy that ends HTTPS', 'http://crm.example.com', undefined],
    ['the same address with a port', 'http://192.168.1.5:8080', '192.168.1.5:8080'],
    ['no Origin: not a browser', undefined, undefined],
  ])('lets %s through', (_label, origin, host) => {
    expect(allows(origin, host)()).toBe(true);
  });

  it.each([
    ['another site', 'https://evil.example.com'],
    ['a subdomain', 'https://a.crm.example.com'],
    ['a lookalike', 'https://crm.example.com.evil.com'],
    ['another port', 'https://crm.example.com:8443'],
    ['the null origin of a sandboxed frame', 'null'],
    ['an empty value', ''],
  ])('refuses %s', (_label, origin) => {
    expect(allows(origin)).toThrow(ForbiddenException);
  });

  it('lets exactly the origins of CORS_ORIGIN through', () => {
    const list = 'http://localhost:5173, http://127.0.0.1:5173';

    expect(allows('http://127.0.0.1:5173', 'localhost:3000', list)()).toBe(true);
    expect(allows('https://localhost:5173', 'localhost:3000', list)).toThrow(ForbiddenException);
    expect(allows('http://localhost:5174', 'localhost:3000', list)).toThrow(ForbiddenException);
  });
});
