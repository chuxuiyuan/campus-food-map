import { Roles } from '../common/decorators/roles.decorator';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsOptional,
} from 'class-validator';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Shop } from '../shops/entities/shop.entity';
import { ShopsService } from '../shops/shops.service';

export class ImportShopsDto {
  @ApiPropertyOptional({ type: [Object], description: '与 v0.1 JSON 兼容的店铺数组' })
  @IsArray()
  @ArrayMinSize(1, { message: 'shops 不能为空数组' })
  shops: any[];

  @ApiPropertyOptional({ example: true, description: '已存在（同 id 或同名）时是否覆盖，默认 true' })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  overwrite?: boolean;
}

@ApiTags('admin-data')
@ApiBearerAuth()
@Roles('admin', 'super_admin')
@Controller('admin/data')
export class DataController {
  constructor(
    private readonly shopsService: ShopsService,
    @InjectRepository(Shop) private readonly shopRepository: Repository<Shop>,
  ) {}

  @Get('export')
  @ApiOperation({ summary: '导出全部店铺 JSON（与 v0.1 字段兼容）' })
  exportAll() {
    return this.shopsService.exportAll();
  }

  @Post('import')
  @HttpCode(200)
  @ApiOperation({ summary: '导入店铺 JSON（按 id / 同名覆盖或跳过）' })
  async importAll(@Body() dto: ImportShopsDto) {
    const overwrite = dto.overwrite !== false;
    let created = 0;
    let updated = 0;
    let skipped = 0;

    for (const item of dto.shops) {
      try {
        const name = typeof item?.name === 'string' ? item.name.trim() : '';
        if (!name) {
          skipped += 1;
          continue;
        }
        const id = Number(item?.id);
        let existing: Shop | null = null;
        if (Number.isInteger(id) && id > 0) {
          existing = await this.shopRepository.findOne({ where: { id } });
        }
        if (!existing) {
          existing = await this.shopRepository.findOne({ where: { name } });
        }
        if (existing && !overwrite) {
          skipped += 1;
          continue;
        }
        const result = await this.shopsService.upsertFromImport(item, existing || undefined);
        if (result === 'created') created += 1;
        else if (result === 'updated') updated += 1;
        else skipped += 1;
      } catch {
        skipped += 1;
      }
    }

    return { created, updated, skipped, total: dto.shops.length };
  }
}
