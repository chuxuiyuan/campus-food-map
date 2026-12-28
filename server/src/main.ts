import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { mkdirSync } from 'fs';
import { resolve } from 'path';
import { AppModule } from './app.module';
import { buildHealthPayload } from './app.controller';
import { formatFileSize, resolveMaxFileSize } from './upload/upload.config';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get(ConfigService);
  const logger = new Logger('Bootstrap');
  const isProduction = process.env.NODE_ENV === 'production';
  const port = Number(config.get<string>('PORT') || process.env.PORT) || 3000;

  // 生产环境强制要求配置足够强度的 JWT_SECRET，避免使用示例密钥上线
  const jwtSecret = (
    process.env.JWT_SECRET ||
    config.get<string>('JWT_SECRET') ||
    ''
  ).trim();
  if (
    isProduction &&
    (jwtSecret.length < 32 ||
      /^(please-change|change-me|changeme|replace-with|change-this)/i.test(jwtSecret))
  ) {
    throw new Error(
      '生产环境必须配置 JWT_SECRET：至少 32 位随机字符串（可用 openssl rand -hex 32 生成），不能使用示例值',
    );
  }

  // Render 等平台位于反向代理之后，开启后限流可以按真实客户端 IP 统计
  if (isProduction) {
    app.getHttpAdapter().getInstance().set('trust proxy', 1);
  }

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false,
    }),
  );

  // CORS_ORIGIN（部署文档推荐）优先；未配置时才回退兼容旧变量名 CORS_ORIGINS
  const primaryCorsOrigin = (config.get<string>('CORS_ORIGIN') || '').trim();
  const rawCorsOrigins = primaryCorsOrigin || (config.get<string>('CORS_ORIGINS') || '');
  let whitelist = rawCorsOrigins
    .split(',')
    .map((item) => item.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  if (isProduction && whitelist.includes('*')) {
    logger.warn('生产环境禁止 CORS_ORIGIN=*，已忽略通配符，仅允许明确列出的域名');
    whitelist = whitelist.filter((item) => item !== '*');
  }
  if (isProduction && whitelist.length === 0) {
    logger.warn('生产环境未配置 CORS_ORIGIN，所有浏览器跨域请求都会被拒绝');
  }

  app.enableCors({
    origin: (origin, callback) => {
      // 无 Origin：服务端调用 / curl / 健康检查
      if (!origin) return callback(null, true);
      const normalized = origin.trim().replace(/\/+$/, '');

      if (whitelist.includes(normalized)) return callback(null, true);

      // 开发环境便利：放行 localhost / 127.0.0.1 任意端口与局域网私有网段
      if (!isProduction) {
        if (whitelist.includes('*')) return callback(null, true);
        if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(normalized)) {
          return callback(null, true);
        }
        const lanOrigin =
          /^https?:\/\/(10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})(:\d+)?$/;
        if (lanOrigin.test(normalized)) return callback(null, true);
      }

      return callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept'],
    optionsSuccessStatus: 204,
    maxAge: 86400,
  });

  const uploadDir = resolve(process.cwd(), config.get<string>('UPLOAD_DIR') || 'uploads');
  mkdirSync(uploadDir, { recursive: true });
  app.useStaticAssets(uploadDir, { prefix: '/uploads' });

  // 根路径健康检查：Railway 探活直接请求 GET /health，返回 { status: 'ok', ... }
  // 业务接口统一使用 { code, message, data }；/api/health 仍返回统一响应结构
  app.getHttpAdapter().getInstance().get('/health', (_req: any, res: any) => {
    res.status(200).json(buildHealthPayload());
  });

  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      stopAtFirstError: true,
    }),
  );

  // Swagger 默认仅非生产环境开放；可通过 SWAGGER_ENABLED=true/false 显式开启或关闭
  const swaggerRaw = String(config.get<string>('SWAGGER_ENABLED') ?? '')
    .trim()
    .toLowerCase();
  const swaggerEnabled = ['true', '1', 'yes', 'on'].includes(swaggerRaw)
    ? true
    : ['false', '0', 'no', 'off'].includes(swaggerRaw)
      ? false
      : !isProduction;
  if (swaggerEnabled) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('校园美食地图 API')
      .setDescription(
        'v0.5.0：公开接口（只读取已通过审核店铺、启用分类、已发布榜单、店铺评价与投票）、用户上传店铺提交、我的提交记录、管理员认证（JWT）、店铺审核、榜单管理与评价投票管理接口。点击右上角 Authorize 输入 Bearer Token 后即可调试管理接口。',
      )
      .setVersion('0.5.0')
      .addBearerAuth(
        { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        'bearer',
      )
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    const swaggerOptions = { swaggerOptions: { persistAuthorization: true } };
    SwaggerModule.setup('api/docs', app, document, swaggerOptions);
    // 兼容旧地址：访问 /docs 时跳转到正式文档地址
    app.getHttpAdapter().getInstance().get('/docs', (_req: any, res: any) => {
      res.redirect(302, '/api/docs');
    });
  } else {
    logger.log('Swagger 文档已关闭（可通过 SWAGGER_ENABLED=true 开启）');
  }

  const maxUploadSize = resolveMaxFileSize(config);
  await app.listen(port, '0.0.0.0');
  logger.log(`服务已启动：0.0.0.0:${port}`);
  logger.log('健康检查：/health（{ status: "ok" }）、/api/health（统一响应）');
  logger.log(
    swaggerEnabled
      ? 'API 前缀：/api　Swagger：/api/docs'
      : 'API 前缀：/api　Swagger：已关闭',
  );
  logger.log(
    `上传目录：/uploads -> ${uploadDir}　单张上限：${formatFileSize(maxUploadSize)}`,
  );
}

bootstrap();
