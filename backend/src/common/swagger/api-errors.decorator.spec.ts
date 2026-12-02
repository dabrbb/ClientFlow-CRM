import {
  ArgumentsHost,
  BadRequestException,
  Controller,
  Get,
  INestApplication,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import { AllExceptionsFilter } from 'src/common/filters/all-exceptions.filter';
import { ApiAuth, ApiError, ApiErrors } from './api-errors.decorator';

@Controller('demo')
@ApiAuth()
class DemoController {
  @Get('plain')
  plain() {
    return 'ok';
  }

  @Get('many')
  @ApiErrors(400, 404)
  many() {
    return 'ok';
  }

  @Get('custom')
  @ApiError(409, 'Custom conflict text')
  custom() {
    return 'ok';
  }
}

describe('Error response documentation', () => {
  let app: INestApplication;
  let document: OpenAPIObject;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ controllers: [DemoController] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().addBearerAuth({ type: 'http', scheme: 'bearer' }, 'bearer').build(),
    );
  });

  afterAll(async () => {
    await app.close();
  });

  const operation = (path: string) =>
    document.paths[path].get as {
      security?: Record<string, string[]>[];
      responses: Record<
        string,
        { description: string; content?: Record<string, { schema: { $ref?: string } }> }
      >;
    };

  const errorRef = '#/components/schemas/ErrorResponseDto';

  it('@ApiAuth on the class adds the bearer scheme and a 401 to every route', () => {
    for (const path of ['/demo/plain', '/demo/many', '/demo/custom']) {
      expect(operation(path).security).toEqual([{ bearer: [] }]);
      expect(operation(path).responses['401'].content?.['application/json'].schema.$ref).toBe(
        errorRef,
      );
    }
  });

  it('@ApiErrors documents each status with the error schema and a default text', () => {
    const { responses } = operation('/demo/many');

    for (const status of ['400', '404']) {
      expect(responses[status].content?.['application/json'].schema.$ref).toBe(errorRef);
      expect(responses[status].description.length).toBeGreaterThan(10);
    }
    expect(responses['409']).toBeUndefined();
  });

  it('@ApiError takes a custom description', () => {
    expect(operation('/demo/custom').responses['409'].description).toBe('Custom conflict text');
  });

  it('the schema lists exactly the properties the filter sends, with message as text or list', () => {
    const schema = document.components?.schemas?.ErrorResponseDto as {
      properties: Record<string, { oneOf?: unknown[] }>;
      required: string[];
    };

    const json = jest.fn<void, [Record<string, unknown>]>();
    const host = {
      switchToHttp: () => ({
        getRequest: () => ({ method: 'GET', url: '/x' }),
        getResponse: () => ({ status: () => ({ json }) }),
      }),
    } as unknown as ArgumentsHost;
    new AllExceptionsFilter().catch(new BadRequestException(['a', 'b']), host);

    expect(Object.keys(schema.properties).sort()).toEqual(
      Object.keys(json.mock.calls[0][0]).sort(),
    );
    expect([...schema.required].sort()).toEqual(Object.keys(schema.properties).sort());
    expect(schema.properties.message.oneOf).toHaveLength(2);
  });
});
