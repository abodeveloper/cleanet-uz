// DB ulanishidan oldin vaqt mintaqasini UTC'ga mixlaymiz (birinchi bo'lib).
import './timezone.setup';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';
import { AppModule } from './app.module';
import { resolveCorsPolicy, isOriginAllowed } from './config/cors.config';
import { setUploadHeaders } from './config/uploads-static.config';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    // Meta webhook imzosi XOM tanadan tekshiriladi (`req.rawBody`).
    rawBody: true,
  });

  // Reverse proxy ortidagi haqiqiy klient IP (X-Forwarded-For).
  app.set('trust proxy', 1);

  // Xavfsizlik sarlavhalari. Bu API (HTML app emas), shuning uchun:
  //  • contentSecurityPolicy o'chirilgan — Swagger UI (/api/docs) ni buzmaslik uchun.
  //  • crossOriginResourcePolicy: cross-origin — /uploads rasmlari frontend
  //    (boshqa origin) tomonidan yuklanishi uchun.
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.useStaticAssets(join(process.cwd(), 'uploads'), {
    prefix: '/uploads',
    setHeaders: setUploadHeaders,
  });

  const corsPolicy = resolveCorsPolicy();

  app.enableCors({
    origin: (origin, callback) => {
      if (isOriginAllowed(origin ?? undefined, corsPolicy)) {
        callback(null, true);
        return;
      }
      callback(new Error(`CORS ruxsat etilmagan: ${origin}`), false);
    },
    credentials: true,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept'],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  // Serverda yopiq: butun API xaritasini internetdagi har kimga ko'rsatardi.
  if (process.env.NODE_ENV !== 'production') {
    const config = new DocumentBuilder()
      .setTitle('Cleanet API')
      .setDescription("Xizmat ko'rsatish korxonalari uchun B2B SaaS ERP")
      .setVersion('1.0')
      .addBearerAuth()
      .build();

    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api/docs', app, document);
  }

  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
