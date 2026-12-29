import { OmitType, PartialType } from '@nestjs/swagger';
import { CreateShopDto } from './create-shop.dto';

/**
 * 已认证商家维护店铺基础信息：
 * 不允许修改分类、公开状态与审核字段；status 等字段由 ValidationPipe 直接拒绝。
 */
export class MerchantUpdateShopDto extends PartialType(
  OmitType(CreateShopDto, ['categoryId'] as const),
) {}
