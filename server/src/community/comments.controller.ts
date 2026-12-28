import {
  Controller,
  Delete,
  Param,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { PostsService } from './posts.service';

@ApiTags('社区评论')
@ApiBearerAuth()
@Controller('comments')
export class CommentsController {
  constructor(private readonly postsService: PostsService) {}

  @Delete(':id')
  @ApiOperation({ summary: '删除自己的评论（管理员亦可删除违规评论）' })
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.postsService.removeComment(user, id);
  }
}
