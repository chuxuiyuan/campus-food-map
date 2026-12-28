import {
  Body,
  Controller,
  HttpCode,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { CreateReportDto } from './dto/create-report.dto';
import { PostsService } from './posts.service';

@ApiTags('社区举报')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(private readonly postsService: PostsService) {}

  @Post()
  @HttpCode(200)
  @ApiOperation({ summary: '举报帖子或评论（需登录，由管理员处理）' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateReportDto) {
    return this.postsService.createReport(user.id, dto);
  }
}
