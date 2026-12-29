import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import {
  AdminFollowsQueryDto,
  AdminShopClaimsQueryDto,
  ApproveShopClaimDto,
  RejectShopClaimDto,
} from './dto/social.dto';
import { FollowsService } from './follows.service';
import { MessagesService } from './messages.service';
import { ShopClaimsService } from './shop-claims.service';

@ApiTags('社交与商家认领管理（管理员）')
@ApiBearerAuth()
@Roles('admin', 'super_admin')
@Controller('admin')
export class AdminSocialController {
  constructor(
    private readonly shopClaimsService: ShopClaimsService,
    private readonly followsService: FollowsService,
    private readonly messagesService: MessagesService,
  ) {}

  @Get('shop-claims')
  @ApiOperation({
    summary: '商家认领申请 / 已认证商家列表（需管理员）',
    description: '支持 status（pending / approved / rejected / revoked）与 keyword 筛选；返回店铺信息与申请人信息。',
  })
  listShopClaims(@Query() query: AdminShopClaimsQueryDto) {
    return this.shopClaimsService.adminList(query);
  }

  @Patch('shop-claims/:id/approve')
  @ApiOperation({ summary: '通过商家认领申请（需管理员，生成已认证商家标识并通过站内短信通知申请人）' })
  approveShopClaim(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ApproveShopClaimDto,
  ) {
    return this.shopClaimsService.approve(user.id, id, dto?.reviewNote || '');
  }

  @Patch('shop-claims/:id/reject')
  @ApiOperation({ summary: '驳回商家认领申请（需管理员，必须填写驳回原因并通知申请人）' })
  rejectShopClaim(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RejectShopClaimDto,
  ) {
    return this.shopClaimsService.reject(user.id, id, dto.reviewNote);
  }

  @Patch('shop-claims/:id/revoke')
  @ApiOperation({ summary: '解除已认证商家认领关系（需管理员，通知申请人）' })
  revokeShopClaim(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.shopClaimsService.revoke(user.id, id);
  }

  @Get('follows')
  @ApiOperation({ summary: '查看用户关注关系（需管理员）' })
  listFollows(@Query() query: AdminFollowsQueryDto) {
    return this.followsService.adminListFollows(query);
  }

  @Delete('messages/:id')
  @ApiOperation({
    summary: '删除被举报的违规私信（需管理员）',
    description: '仅用于举报处理流程；删除单条消息并同步将相关待处理举报标记为已处理，不开放普通用户会话列表。',
  })
  deleteMessage(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.messagesService.adminDeleteMessage(user.id, id);
  }
}
