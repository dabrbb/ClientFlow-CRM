import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Request, Response } from 'express';
import { STATUS_CODES } from 'node:http';

export interface ErrorBody {
  statusCode: number;
  error: string;
  message: string | string[];
  path: string;
  timestamp: string;
}

interface Normalized {
  status: number;
  message: string | string[];
  error?: string;
}

// Prisma errors that mean something to the caller. Messages are fixed strings on purpose: the
// error's own text and `meta` carry column names and values, which must not leave the server.
const PRISMA_UNIQUE_VIOLATION = 'P2002';
const PRISMA_RECORD_NOT_FOUND = 'P2025';

const INTERNAL_MESSAGE = 'Internal server error';

// One error shape for every failure. Anything that is not an HttpException or a known Prisma
// error becomes a 500 with a generic message; the real error goes to the server log only.
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();

    const { status, message, error } = this.normalize(exception);

    if (status >= Number(HttpStatus.INTERNAL_SERVER_ERROR)) {
      this.logger.error(
        `${req.method} ${req.url} -> ${status}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    const body: ErrorBody = {
      statusCode: status,
      error: error ?? STATUS_CODES[status] ?? 'Error',
      message,
      path: req.url,
      timestamp: new Date().toISOString(),
    };

    res.status(status).json(body);
  }

  private normalize(exception: unknown): Normalized {
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const response = exception.getResponse();

      if (typeof response === 'string') {
        return { status, message: response };
      }

      const { message, error } = response as { message?: string | string[]; error?: string };
      return { status, message: message ?? exception.message, error };
    }

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === PRISMA_UNIQUE_VIOLATION) {
        return {
          status: HttpStatus.CONFLICT,
          message: 'A record with the same unique value already exists',
        };
      }
      if (exception.code === PRISMA_RECORD_NOT_FOUND) {
        return { status: HttpStatus.NOT_FOUND, message: 'Record not found' };
      }
    }

    return { status: HttpStatus.INTERNAL_SERVER_ERROR, message: INTERNAL_MESSAGE };
  }
}
