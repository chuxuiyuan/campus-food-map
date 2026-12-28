import { Roles } from '../common/decorators/roles.decorator';
import {
  BadRequestException,
  Controller,
  HttpCode,
  HttpException,
  HttpStatus,
  InternalServerErrorException,
  Ip,
  Logger,
  PayloadTooLargeException,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiPayloadTooLargeResponse,
  ApiResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import { join, resolve } from 'path';
import { Public } from '../common/decorators/public.decorator';
import {
  formatFileSize,
  resolveMaxFileSize,
} from './upload.config';

const MIME_EXT: Record<string, string[]> = {
  'image/jpeg': ['jpg', 'jpeg'],
  'image/png': ['png'],
  'image/webp': ['webp'],
};

/** 公开上传防刷：同一 IP 10 分钟内最多 10 张 */
const PUBLIC_UPLOAD_WINDOW_MS = 10 * 60 * 1000;
const PUBLIC_UPLOAD_MAX_PER_WINDOW = 10;

@ApiTags('图片上传')
@Controller('upload')
export class UploadController {
  private readonly logger = new Logger('Upload');
  private readonly publicUploadLog = new Map<string, number[]>();

  constructor(private readonly configService: ConfigService) {}

  @Post()
  @HttpCode(200)
  @ApiBearerAuth()
  @Roles('admin', 'super_admin')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: '图片文件，字段名必须为 file；支持 jpg/jpeg/png/webp；最大 5MB',
        },
      },
    },
  })
  @ApiOperation({
    summary: '上传商品图片（需 JWT）',
    description:
      '使用 multipart/form-data，字段名固定为 file。仅允许真实图片文件（jpg/jpeg/png/webp），单张不超过 5MB，保存到 server/uploads 并返回可访问 URL。',
  })
  @ApiResponse({
    status: 200,
    description: '上传成功，返回 { url, filename, size, mime }',
    schema: {
      type: 'object',
      properties: {
        code: { type: 'number', example: 0 },
        message: { type: 'string', example: 'ok' },
        data: {
          type: 'object',
          properties: {
            url: { type: 'string', example: 'https://api.example.com/uploads/202612/uuid.jpg' },
            filename: { type: 'string', example: '202612/uuid.jpg' },
            size: { type: 'number', example: 102400 },
            mime: { type: 'string', example: 'image/jpeg' },
          },
        },
      },
    },
  })
  @ApiBadRequestResponse({ description: '未选择文件、字段名错误、类型不支持或文件内容与格式不符（code=400）' })
  @ApiUnauthorizedResponse({ description: '未登录或 Token 失效（code=401）' })
  @ApiPayloadTooLargeResponse({ description: '图片超过大小上限（code=413）' })
  async upload(@UploadedFile() file: Express.Multer.File) {
    return this.saveImage(file);
  }

  @Post('public')
  @HttpCode(200)
  @Public()
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: '图片文件，字段名必须为 file；支持 jpg/jpeg/png/webp；最大 5MB',
        },
      },
    },
  })
  @ApiOperation({
    summary: '用户端上传图片（公开，用于上传店铺封面）',
    description:
      '无需登录，供用户端「上传店铺」页面上传封面使用；规则与后台一致（jpg/jpeg/png/webp、单张不超过 5MB）。同一 IP 10 分钟内最多上传 10 张，超出返回 429。',
  })
  @ApiBadRequestResponse({ description: '未选择文件、字段名错误、类型不支持或文件内容与格式不符（code=400）' })
  @ApiPayloadTooLargeResponse({ description: '图片超过大小上限（code=413）' })
  @ApiTooManyRequestsResponse({ description: '上传过于频繁，请稍后再试（code=429）' })
  async uploadPublic(@UploadedFile() file: Express.Multer.File, @Ip() ip?: string) {
    const client = (ip || 'unknown').toString();
    this.enforcePublicUploadRateLimit(client);
    const saved = await this.saveImage(file);
    this.logger.log(`公开上传完成 ip=${client} filename=${saved.filename} size=${saved.size}`);
    return saved;
  }

  /** 公开上传限流（内存滑动窗口，按 IP 计数） */
  private enforcePublicUploadRateLimit(key: string) {
    const now = Date.now();
    const windowStart = now - PUBLIC_UPLOAD_WINDOW_MS;
    if (this.publicUploadLog.size > 2000) {
      for (const [ip, hits] of this.publicUploadLog) {
        const kept = hits.filter((t) => t > windowStart);
        if (kept.length) this.publicUploadLog.set(ip, kept);
        else this.publicUploadLog.delete(ip);
      }
    }
    const hits = (this.publicUploadLog.get(key) || []).filter((t) => t > windowStart);
    if (hits.length >= PUBLIC_UPLOAD_MAX_PER_WINDOW) {
      this.logger.warn(`公开上传过于频繁 ip=${key} hits=${hits.length}`);
      throw new HttpException('上传过于频繁，请稍后再试', HttpStatus.TOO_MANY_REQUESTS);
    }
    hits.push(now);
    this.publicUploadLog.set(key, hits);
  }

  /** 图片保存与校验（后台与公开上传共用） */
  private async saveImage(file: Express.Multer.File) {
    const maxSize = resolveMaxFileSize(this.configService);
    const maxSizeText = formatFileSize(maxSize);

    if (!file) {
      throw new BadRequestException('请选择要上传的图片（表单字段名 file）');
    }
    if (file.size > maxSize) {
      throw new PayloadTooLargeException(`图片大小不能超过 ${maxSizeText}`);
    }

    const mime = (file.mimetype || '').toLowerCase();
    const extRaw = (file.originalname.split('.').pop() || '').toLowerCase();
    const allowedExts = MIME_EXT[mime];
    if (!allowedExts || !allowedExts.includes(extRaw)) {
      throw new BadRequestException('仅支持 jpg/jpeg/png/webp 图片');
    }

    // 文件头魔数校验，防止伪造 MIME
    const buf = file.buffer;
    const isJpeg = buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    const isPng =
      buf.length > 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47;
    const isWebp =
      buf.length > 12 &&
      buf.toString('ascii', 0, 4) === 'RIFF' &&
      buf.toString('ascii', 8, 12) === 'WEBP';
    const magicOk =
      (mime === 'image/jpeg' && isJpeg) ||
      (mime === 'image/png' && isPng) ||
      (mime === 'image/webp' && isWebp);
    if (!magicOk) {
      throw new BadRequestException('图片内容与格式不符，仅支持真实的 jpg/jpeg/png/webp 图片');
    }

    const isProduction = process.env.NODE_ENV === 'production';
    const configuredBase = (
      this.configService.get<string>('PUBLIC_BASE_URL') ||
      process.env.RENDER_EXTERNAL_URL ||
      ''
    )
      .trim()
      .replace(/\/+$/, '');
    if (isProduction) {
      if (!configuredBase) {
        throw new InternalServerErrorException(
          '生产环境必须配置 PUBLIC_BASE_URL 或 RENDER_EXTERNAL_URL',
        );
      }
      if (!/^https:\/\//i.test(configuredBase)) {
        throw new InternalServerErrorException('生产环境 PUBLIC_BASE_URL 必须使用 HTTPS');
      }
      if (/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(configuredBase)) {
        throw new InternalServerErrorException(
          '生产环境 PUBLIC_BASE_URL 不能使用 localhost 或 127.0.0.1',
        );
      }
    }
    const baseUrl =
      configuredBase ||
      `http://localhost:${this.configService.get<string>('PORT') || 3000}`;

    const uploadRoot = resolve(
      process.cwd(),
      this.configService.get<string>('UPLOAD_DIR') || 'uploads',
    );
    const now = new Date();
    const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
    const ext = extRaw === 'jpeg' ? 'jpg' : extRaw;
    // 不使用用户原始文件名，统一使用「年月目录 + UUID + 白名单扩展名」
    const relativePath = `${ym}/${randomUUID()}.${ext}`;
    const absolutePath = join(uploadRoot, relativePath);

    await fs.mkdir(join(uploadRoot, ym), { recursive: true });
    await fs.writeFile(absolutePath, buf, { flag: 'wx' });

    return {
      url: `${baseUrl}/uploads/${relativePath}`,
      filename: relativePath,
      size: buf.length,
      mime,
      maxSize,
    };
  }
}
