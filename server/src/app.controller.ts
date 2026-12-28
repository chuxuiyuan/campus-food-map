import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from './common/decorators/public.decorator';

export function buildHealthPayload() {
  return {
    status: 'ok',
    service: 'campus-food-map-server',
    version: '0.4.0',
    time: new Date().toISOString(),
  };
}

@ApiTags('公开接口')
@Controller('health')
export class AppController {
  @Public()
  @Get()
  @ApiOperation({ summary: '健康检查（同时提供根路径 /health 供 Railway 健康检查使用）' })
  health() {
    return buildHealthPayload();
  }
}
