import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { HealthResponseDto } from './health-response.dto';

@ApiTags('Health')
@Controller()
export class AppController {
  @Get()
  @ApiOperation({ summary: 'Health check', description: 'Public. No token needed.' })
  @ApiOkResponse({ type: HealthResponseDto })
  health() {
    return {
      name: 'ClientFlow CRM API',
      status: 'ok',
      version: '1.0.0',
    };
  }
}
