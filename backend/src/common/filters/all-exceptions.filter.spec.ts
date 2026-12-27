import {
  ArgumentsHost,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AllExceptionsFilter, ErrorBody } from './all-exceptions.filter';

const prismaError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError('raw prisma text: Unique constraint on (email)', {
    code,
    clientVersion: 'test',
    meta: { target: ['email'] },
  });

describe('AllExceptionsFilter', () => {
  const filter = new AllExceptionsFilter();
  let loggerError: jest.SpyInstance;

  beforeEach(() => {
    loggerError = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });

  afterEach(() => {
    loggerError.mockRestore();
  });

  const run = (exception: unknown): { status: number; body: ErrorBody } => {
    const json = jest.fn<void, [ErrorBody]>();
    const status = jest.fn<{ json: typeof json }, [number]>().mockReturnValue({ json });
    const host = {
      switchToHttp: () => ({
        getRequest: () => ({ method: 'GET', url: '/clients/5?x=1' }),
        getResponse: () => ({ status }),
      }),
    } as unknown as ArgumentsHost;

    filter.catch(exception, host);

    return { status: status.mock.calls[0][0], body: json.mock.calls[0][0] };
  };

  it.each([
    [new BadRequestException('bad'), 400, 'Bad Request', 'bad'],
    [new UnauthorizedException(), 401, 'Unauthorized', 'Unauthorized'],
    [new ForbiddenException('nope'), 403, 'Forbidden', 'nope'],
    [new NotFoundException('Client not found'), 404, 'Not Found', 'Client not found'],
    [new ConflictException('exists'), 409, 'Conflict', 'exists'],
  ])('keeps the status and message of %p', (exception, status, error, message) => {
    const result = run(exception);

    expect(result.status).toBe(status);
    expect(result.body).toEqual({
      statusCode: status,
      error,
      message,
      path: '/clients/5?x=1',
      timestamp: expect.any(String) as string,
    });
    expect(loggerError).not.toHaveBeenCalled();
  });

  it('keeps an array of validation messages as an array', () => {
    const messages = ['name must be longer', 'email must be an email'];

    expect(run(new BadRequestException(messages)).body.message).toEqual(messages);
  });

  it('handles an HttpException built from a plain string', () => {
    const result = run(new HttpException('teapot', 418));

    expect(result.status).toBe(418);
    expect(result.body).toMatchObject({ statusCode: 418, message: 'teapot' });
  });

  it('puts an ISO timestamp in the body', () => {
    const { timestamp } = run(new NotFoundException()).body;

    expect(new Date(timestamp).toISOString()).toBe(timestamp);
  });

  describe('Prisma errors', () => {
    it('P2002 (unique violation) is a 409 without column names or values', () => {
      const result = run(prismaError('P2002'));

      expect(result.status).toBe(409);
      expect(result.body).toMatchObject({ statusCode: 409, error: 'Conflict' });
      expect(JSON.stringify(result.body)).not.toMatch(/email|raw prisma|target/i);
      expect(loggerError).not.toHaveBeenCalled();
    });

    it('P2025 (record not found) is a 404', () => {
      const result = run(prismaError('P2025'));

      expect(result.status).toBe(404);
      expect(result.body).toMatchObject({ statusCode: 404, error: 'Not Found' });
      expect(JSON.stringify(result.body)).not.toMatch(/raw prisma/i);
    });

    it('any other Prisma code is a generic 500 and is logged', () => {
      const result = run(prismaError('P2003'));

      expect(result.status).toBe(500);
      expect(result.body.message).toBe('Internal server error');
      expect(JSON.stringify(result.body)).not.toMatch(/raw prisma|email/i);
      expect(loggerError).toHaveBeenCalledTimes(1);
    });
  });

  describe('errors of the body parser', () => {
    const httpError = (fields: Record<string, unknown>) =>
      Object.assign(new Error('raw parser text "SECRET"'), fields);

    it.each([
      [413, 'Payload Too Large', 'Request body is too large'],
      [
        415,
        'Unsupported Media Type',
        'Unsupported charset or content encoding of the request body',
      ],
      [400, 'Bad Request', 'Request body could not be read'],
    ])('%i keeps its status with a fixed text and is not logged', (status, error, message) => {
      const result = run(httpError({ status, statusCode: status, expose: true }));

      expect(result.status).toBe(status);
      expect(result.body).toMatchObject({ statusCode: status, error, message });
      expect(JSON.stringify(result.body)).not.toContain('SECRET');
      expect(loggerError).not.toHaveBeenCalled();
    });

    it.each<[string, Record<string, unknown>]>([
      ['a 5xx', { status: 500, statusCode: 500, expose: true }],
      ['a hidden error', { status: 404, statusCode: 404, expose: false }],
      ['only a status', { status: 404 }],
      ['no expose flag', { status: 404, statusCode: 404 }],
      ['two different numbers', { status: 404, statusCode: 400, expose: true }],
      ['a status that is text', { status: '404', statusCode: '404', expose: true }],
    ])('%s stays a logged 500', (_name, fields) => {
      const result = run(httpError(fields));

      expect(result.status).toBe(500);
      expect(result.body.message).toBe('Internal server error');
      expect(loggerError).toHaveBeenCalledTimes(1);
    });
  });

  describe('unknown errors', () => {
    it.each<[string, unknown]>([
      ['an Error with internals', new Error('connect ECONNREFUSED 10.0.0.5:5432 password=secret')],
      ['a TypeError', new TypeError("Cannot read properties of undefined (reading 'id')")],
      ['a thrown string', 'boom with internals'],
      ['null', null],
      ['an object', { secret: 'x' }],
    ])('%s gives a 500 with a generic message and no internals', (_name, thrown) => {
      const result = run(thrown);

      expect(result.status).toBe(500);
      expect(result.body).toEqual({
        statusCode: 500,
        error: 'Internal Server Error',
        message: 'Internal server error',
        path: '/clients/5?x=1',
        timestamp: expect.any(String) as string,
      });
      expect(JSON.stringify(result.body)).not.toMatch(/ECONNREFUSED|secret|undefined|boom/);
    });

    it('logs the real error with its stack on the server only', () => {
      const error = new Error('db exploded');

      run(error);

      expect(loggerError).toHaveBeenCalledTimes(1);
      expect(loggerError).toHaveBeenCalledWith(expect.stringContaining('500'), error.stack);
    });
  });
});
