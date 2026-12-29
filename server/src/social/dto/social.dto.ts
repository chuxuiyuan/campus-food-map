import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class PageQueryDto {
  @ApiPropertyOptional({ example: 1, description: '页码，默认 1' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'page 必须为整数' })
  @Min(1, { message: 'page 最小为 1' })
  page?: number;

  @ApiPropertyOptional({ example: 10, description: '每页条数，默认 10，最大 50' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'pageSize 必须为整数' })
  @Min(1, { message: 'pageSize 最小为 1' })
  @Max(50, { message: 'pageSize 最大为 50' })
  pageSize?: number;
}

export class CreateConversationDto {
  @ApiPropertyOptional({ description: '对方用户 ID（与 recipientId 二选一）' })
  @IsOptional()
  @IsUUID('4', { message: 'userId 必须为有效的用户 ID' })
  userId?: string;

  @ApiPropertyOptional({ description: '对方用户 ID（兼容字段）' })
  @IsOptional()
  @IsUUID('4', { message: 'recipientId 必须为有效的用户 ID' })
  recipientId?: string;
}

export class SendMessageDto {
  @ApiProperty({ example: '你好，请问二食堂几点开门？', description: '消息文本（1–2000 字）' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: '消息内容必须为字符串' })
  @MinLength(1, { message: '消息内容不能为空' })
  @MaxLength(2000, { message: '消息内容最多 2000 个字' })
  content: string;

  @ApiPropertyOptional({ description: '禁用字段：sender_id 由后端按当前登录用户生成，传入将被忽略', deprecated: true })
  @IsOptional()
  @IsString({ message: 'sender_id 必须为字符串' })
  sender_id?: string;

  @ApiPropertyOptional({ description: '禁用字段：senderId 由后端按当前登录用户生成，传入将被忽略', deprecated: true })
  @IsOptional()
  @IsString({ message: 'senderId 必须为字符串' })
  senderId?: string;
}

export class CreateShopClaimDto {
  @ApiProperty({ example: 1, description: '要认领的已上架店铺 ID' })
  @Type(() => Number)
  @IsInt({ message: '店铺 ID 必须为整数' })
  @Min(1, { message: '店铺 ID 不正确' })
  shopId: number;

  @ApiProperty({ example: '13800138000 / 微信同号', description: '联系方式（1–100 字）' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: '联系方式必须为字符串' })
  @MinLength(1, { message: '请填写联系方式' })
  @MaxLength(100, { message: '联系方式最多 100 个字' })
  contact: string;

  @ApiProperty({ example: '我是店铺经营者，希望认领并维护店铺信息。', description: '申请人说明（1–1000 字）' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: '申请人说明必须为字符串' })
  @MinLength(1, { message: '请填写申请人说明' })
  @MaxLength(1000, { message: '申请人说明最多 1000 个字' })
  reason: string;

  @ApiPropertyOptional({ description: '禁用字段：申请人由后端按当前登录用户生成，传入将被忽略', deprecated: true })
  @IsOptional()
  @IsString({ message: 'user_id 必须为字符串' })
  user_id?: string;

  @ApiPropertyOptional({ description: '禁用字段：applicant_id 由后端按当前登录用户生成，传入将被忽略', deprecated: true })
  @IsOptional()
  @IsString({ message: 'applicant_id 必须为字符串' })
  applicant_id?: string;

  @ApiPropertyOptional({ description: '禁用字段：applicantId 由后端按当前登录用户生成，传入将被忽略', deprecated: true })
  @IsOptional()
  @IsString({ message: 'applicantId 必须为字符串' })
  applicantId?: string;
}

export class ApproveShopClaimDto {
  @ApiPropertyOptional({
    example: '核对无误，请按规范维护店铺信息。',
    description: '审核通过说明（选填，0–500 字，将随站内短信告知申请人）',
  })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: '审核说明必须为字符串' })
  @MaxLength(500, { message: '审核说明最多 500 个字' })
  reviewNote?: string;
}

export class RejectShopClaimDto {
  @ApiProperty({ example: '联系方式无法核实，请补充店铺经营证明。', description: '驳回原因（1–500 字）' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: '驳回原因必须为字符串' })
  @MinLength(1, { message: '请填写驳回原因' })
  @MaxLength(500, { message: '驳回原因最多 500 个字' })
  reviewNote: string;
}

export class AdminShopClaimsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ example: 'pending', description: '状态：pending / approved / rejected / revoked' })
  @IsOptional()
  @IsIn(['pending', 'approved', 'rejected', 'revoked'], { message: '认领状态参数不正确' })
  status?: 'pending' | 'approved' | 'rejected' | 'revoked';

  @ApiPropertyOptional({ example: '食堂', description: '店铺名 / 申请人昵称 / 联系方式关键词' })
  @IsOptional()
  @IsString({ message: 'keyword 必须为字符串' })
  keyword?: string;
}

export class AdminFollowsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ example: '同学', description: '关注人 / 被关注人昵称关键词' })
  @IsOptional()
  @IsString({ message: 'keyword 必须为字符串' })
  keyword?: string;
}

export class NotificationsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ example: false, description: '只返回未读通知' })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  unreadOnly?: boolean;

  @ApiPropertyOptional({
    example: 'interaction',
    description: '通知分组：all（全部，默认）/ interaction（互动提醒）/ system（系统通知）',
  })
  @IsOptional()
  @IsIn(['all', 'interaction', 'system'], { message: '通知分组参数不正确' })
  group?: 'all' | 'interaction' | 'system';

  @ApiPropertyOptional({ example: 'comment', description: '按通知类型筛选' })
  @IsOptional()
  @IsString({ message: 'type 必须为字符串' })
  @MaxLength(40, { message: 'type 过长' })
  type?: string;
}

export class UpdateNotificationSettingsDto {
  @ApiPropertyOptional({ description: '是否接收评论通知' })
  @IsOptional()
  @IsBoolean({ message: 'commentEnabled 必须为布尔值' })
  commentEnabled?: boolean;

  @ApiPropertyOptional({ description: '是否接收点赞通知' })
  @IsOptional()
  @IsBoolean({ message: 'likeEnabled 必须为布尔值' })
  likeEnabled?: boolean;

  @ApiPropertyOptional({ description: '是否接收回复通知' })
  @IsOptional()
  @IsBoolean({ message: 'replyEnabled 必须为布尔值' })
  replyEnabled?: boolean;

  @ApiPropertyOptional({ description: '是否接收关注通知' })
  @IsOptional()
  @IsBoolean({ message: 'followEnabled 必须为布尔值' })
  followEnabled?: boolean;

  @ApiPropertyOptional({ description: '是否接收商家认领通知' })
  @IsOptional()
  @IsBoolean({ message: 'merchantClaimEnabled 必须为布尔值' })
  merchantClaimEnabled?: boolean;

  @ApiPropertyOptional({ description: '是否接收社区公告通知' })
  @IsOptional()
  @IsBoolean({ message: 'announcementEnabled 必须为布尔值' })
  announcementEnabled?: boolean;

  @ApiPropertyOptional({ description: '系统通知（评价审核）不可关闭，传入 false 将返回 400' })
  @IsOptional()
  @IsBoolean({ message: 'ratingReviewEnabled 必须为布尔值' })
  ratingReviewEnabled?: boolean;

  @ApiPropertyOptional({ description: '系统通知（账号处罚）不可关闭，传入 false 将返回 400' })
  @IsOptional()
  @IsBoolean({ message: 'accountPenaltyEnabled 必须为布尔值' })
  accountPenaltyEnabled?: boolean;
}

export class PublishAnnouncementDto {
  @ApiProperty({ example: '期末食堂延长营业时间', description: '公告标题（1–120 字）' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: '公告标题必须为字符串' })
  @MinLength(1, { message: '请填写公告标题' })
  @MaxLength(120, { message: '公告标题最多 120 个字' })
  title: string;

  @ApiProperty({ example: '本周起二食堂夜宵窗口营业至 23:00。', description: '公告正文（1–1000 字）' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: '公告内容必须为字符串' })
  @MinLength(1, { message: '请填写公告内容' })
  @MaxLength(1000, { message: '公告内容最多 1000 个字' })
  content: string;
}

export class AdminNotificationsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ description: '通知类型筛选' })
  @IsOptional()
  @IsString({ message: 'type 必须为字符串' })
  @MaxLength(40, { message: 'type 过长' })
  type?: string;

  @ApiPropertyOptional({ description: '接收用户 ID 筛选' })
  @IsOptional()
  @IsUUID('4', { message: 'userId 必须为有效的用户 ID' })
  userId?: string;

  @ApiPropertyOptional({ description: '标题 / 内容 / 用户昵称关键词' })
  @IsOptional()
  @IsString({ message: 'keyword 必须为字符串' })
  @MaxLength(100, { message: 'keyword 过长' })
  keyword?: string;
}
