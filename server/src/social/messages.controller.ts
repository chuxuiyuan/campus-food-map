import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { CreateConversationDto, PageQueryDto, SendMessageDto } from './dto/social.dto';
import { MessagesService } from './messages.service';

@ApiTags('私信')
@ApiBearerAuth()
@Controller('conversations')
export class ConversationsController {
  constructor(private readonly messagesService: MessagesService) {}

  @Get()
  @ApiOperation({ summary: '我的会话列表（需登录，只返回当前用户参与的会话）' })
  list(@CurrentUser() user: AuthUser) {
    return this.messagesService.listConversations(user.id);
  }

  @Post()
  @HttpCode(200)
  @ApiOperation({ summary: '创建或获取与目标用户的私信会话（需登录，不能向自己发私信）' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateConversationDto) {
    return this.messagesService.createConversation(user.id, dto);
  }

  @Get(':id/messages')
  @ApiOperation({ summary: '查看会话历史消息（需登录，仅会话参与者可访问）' })
  listMessages(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Query() query: PageQueryDto,
  ) {
    return this.messagesService.listMessages(user.id, id, query);
  }

  @Post(':id/messages')
  @HttpCode(200)
  @ApiOperation({
    summary: '发送文本消息（需登录，仅会话参与者可发送；sender_id 由后端生成）',
  })
  send(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SendMessageDto,
  ) {
    return this.messagesService.sendMessage(user.id, id, dto);
  }
}

@ApiTags('私信')
@ApiBearerAuth()
@Controller('messages')
export class MessagesController {
  constructor(private readonly messagesService: MessagesService) {}

  @Patch(':id/read')
  @ApiOperation({ summary: '标记单条私信已读（需登录，仅会话参与者可标记）' })
  markRead(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.messagesService.markRead(user.id, id);
  }
}
