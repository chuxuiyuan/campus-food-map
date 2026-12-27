import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request, Response } from 'express';
import { formatFileSize, resolveMaxFileSize } from '../../upload/upload.config';

/** 统一错误响应：{ code: HTTP 状态码, message, data: null } */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  constructor(private readonly configService: ConfigService) {}

  catch(exception: any, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const maxFileSizeText = formatFileSize(resolveMaxFileSize(this.configService));

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = '服务器内部错误';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else if (body && typeof body === 'object') {
        const raw = (body as any).message;
        if (Array.isArray(raw)) message = raw[0] || '参数错误';
        else if (typeof raw === 'string') message = raw;
        else message = (body as any).error || exception.message;
      }

      // Nest 会把 Multer 的 LIMIT_FILE_SIZE / LIMIT_UNEXPECTED_FILE 转成 HttpException，
      // 这里还原为与上传接口一致的中文提示
      if (
        status === HttpStatus.PAYLOAD_TOO_LARGE ||
        /(file too large|payload too large)/i.test(message)
      ) {
        status = HttpStatus.PAYLOAD_TOO_LARGE;
        message = `图片大小不能超过 ${maxFileSizeText}`;
      } else if (
        status === HttpStatus.BAD_REQUEST &&
        /(unexpected file field|too many files|unexpected end of form)/i.test(message)
      ) {
        message = '上传字段名应为 file 且仅支持单张图片';
      } else if (
        status === HttpStatus.NOT_FOUND &&
        /^cannot (get|post|put|patch|delete|options|head) /i.test(message)
      ) {
        message = '接口不存在';
      } else if (status === HttpStatus.FORBIDDEN && /forbidden resource/i.test(message)) {
        message = '当前账号无权执行该操作';
      }
    } else if (exception && exception.code === 'LIMIT_FILE_SIZE') {
      status = HttpStatus.PAYLOAD_TOO_LARGE;
      message = `图片大小不能超过 ${maxFileSizeText}`;
    } else if (exception && (exception.status === 413 || exception.statusCode === 413)) {
      status = HttpStatus.PAYLOAD_TOO_LARGE;
      message = `图片大小不能超过 ${maxFileSizeText}`;
    } else if (exception && exception.code === 'LIMIT_UNEXPECTED_FILE') {
      status = HttpStatus.BAD_REQUEST;
      message = '上传字段名应为 file 且仅支持单张图片';
    } else if (exception && exception.code === '23505') {
      status = HttpStatus.CONFLICT;
      message = '数据已存在，违反唯一约束';
    } else if (exception && exception.code === '23503') {
      status = HttpStatus.CONFLICT;
      message = '存在关联数据，无法完成操作';
    } else {
      this.logger.error(
        `${request.method} ${request.url} -> ${exception?.message || exception}`,
        exception?.stack,
      );
    }

    response.status(status).json({
      code: status,
      message,
      data: null,
    });
  }
}
