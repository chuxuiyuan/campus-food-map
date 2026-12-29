import { Body, Controller, Get, Ip, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Public, RequireAuth } from '../common/decorators/public.decorator';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { MerchantUpdateShopDto } from './dto/merchant-update-shop.dto';
import { MySubmissionsQueryDto } from './dto/my-submissions-query.dto';
import { QueryShopsDto } from './dto/query-shops.dto';
import { SubmitShopDto } from './dto/submit-shop.dto';
import { ShopsService } from './shops.service';

@ApiTags('公开接口')
@Public()
@Controller('shops')
export class ShopsController {
  constructor(private readonly shopsService: ShopsService) {}

  @Get()
  @ApiOperation({
    summary: '获取已上架店铺（仅 published 且分类 active）',
    description: '公开只读接口，游客可直接浏览；强制只返回 status=published 且所属分类 status=active 的店铺；支持关键词、分类、排序与分页。',
  })
  list(@Query() query: QueryShopsDto) {
    return this.shopsService.list(query, { onlyPublished: true });
  }

  @Post()
  @RequireAuth()
  @ApiBearerAuth()
  @ApiOperation({
    summary: '用户上传店铺（需登录，提交后进入待审核）',
    description:
      '需携带 Supabase JWT。新店铺固定为 pending（待审核），source 记为 user，submitted_by 记录当前用户；不会出现在公开接口。同一用户 10 分钟内最多提交 5 次，超出返回 429。',
  })
  submit(@Body() dto: SubmitShopDto, @CurrentUser() user: AuthUser, @Ip() ip?: string) {
    return this.shopsService.submitByUser(dto, user, ip);
  }

  @Get('my-submissions')
  @RequireAuth()
  @ApiBearerAuth()
  @ApiOperation({
    summary: '我的提交记录（需登录）',
    description:
      '返回当前登录用户提交的店铺及审核状态 / 审核记录；被驳回的记录会返回驳回原因（reviewNote）与历史审核记录列表（reviews）。',
  })
  mySubmissions(@Query() query: MySubmissionsQueryDto, @CurrentUser() user: AuthUser) {
    return this.shopsService.mySubmissions(user.id, query);
  }

  @Get(':id')
  @ApiOperation({
    summary: '获取已上架店铺详情（含菜品、评价与投票统计）',
    description:
      '仅 published 且所属分类 active 的店铺可访问，否则返回 404；返回 voteCount / todayVoteCount / reviewCount / reviewAvg 与 isVerifiedMerchant（是否已认证商家），传入 deviceId 时额外返回当前设备今日是否已投票 hasVotedToday。',
  })
  @ApiQuery({ name: 'deviceId', required: false, description: '设备标识（8–64 位字母、数字、下划线或连字符），用于返回 hasVotedToday' })
  detail(@Param('id', ParseIntPipe) id: number, @Query('deviceId') deviceId?: string) {
    return this.shopsService.findOnePublic(id, deviceId);
  }

  @Patch(':id')
  @RequireAuth()
  @ApiBearerAuth()
  @ApiOperation({
    summary: '已认证商家维护店铺基础信息（需登录且为已通过认领的商家）',
    description:
      '仅该店铺当前 approved 认领申请人可调用；可修改名称、位置、价格、评分、营业时间、标签、简介、封面与菜品，不允许修改分类与公开状态（status 字段会被参数校验拒绝）。',
  })
  updateByMerchant(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: MerchantUpdateShopDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.shopsService.updateByMerchant(user.id, id, dto);
  }
}
