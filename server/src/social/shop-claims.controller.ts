import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { CreateShopClaimDto } from './dto/social.dto';
import { ShopClaimsService } from './shop-claims.service';

@ApiTags('商家认领')
@ApiBearerAuth()
@Controller('shop-claims')
export class ShopClaimsController {
  constructor(private readonly shopClaimsService: ShopClaimsService) {}

  @Post()
  @HttpCode(200)
  @ApiOperation({
    summary: '提交商家认领申请（需登录；applicant_id 由后端生成，忽略前端传入的 user_id）',
  })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateShopClaimDto) {
    return this.shopClaimsService.create(user.id, dto);
  }

  @Get('mine')
  @ApiOperation({ summary: '我的商家认领申请（需登录，仅返回自己的申请）' })
  mine(@CurrentUser() user: AuthUser) {
    return this.shopClaimsService.listMine(user.id);
  }
}
