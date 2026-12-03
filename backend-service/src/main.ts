import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { json, urlencoded } from 'express';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // În spatele proxy-urilor (Next rewrite, Render, Cloudflare) req.ip ar fi IP-ul proxy-ului,
  // iar rate-limiting-ul ar bloca toți utilizatorii împreună.
  app.set('trust proxy', true);

  // Mărește limita de body pentru a permite upload-uri mari (imagini/video)
  app.use(json({ limit: '50mb' }));
  app.use(urlencoded({ limit: '50mb', extended: true }));

  // Origini permise: listă separată prin virgulă în FRONTEND_URL.
  // ALLOW_TUNNEL=true permite și link-uri Cloudflare Quick Tunnel (*.trycloudflare.com).
  const allowedOrigins = (process.env.FRONTEND_URL ?? 'http://localhost:3000')
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean);
  // Render injectează automat URL-ul public al serviciului.
  if (process.env.RENDER_EXTERNAL_URL) allowedOrigins.push(process.env.RENDER_EXTERNAL_URL);
  const allowTunnel = process.env.ALLOW_TUNNEL === 'true';
  const corsOrigin = (
    origin: string | undefined,
    cb: (err: Error | null, allow?: boolean) => void,
  ) => {
    // Cereri same-origin / server-to-server (fără header Origin) sunt permise.
    if (!origin) return cb(null, true);
    if (allowedOrigins.includes(origin)) return cb(null, true);
    if (allowTunnel && /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(origin)) {
      return cb(null, true);
    }
    return cb(null, false);
  };

  // Activare CORS pentru frontend (Next.js)
  app.enableCors({
    origin: corsOrigin,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Range', 'Accept-Ranges', 'Content-Range'],
    exposedHeaders: ['Content-Range', 'Accept-Ranges', 'Content-Length'],
    credentials: true,
  });

  // Activare validare globală pentru DTO-uri (class-validator)
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // elimină câmpurile necunoscute
      forbidNonWhitelisted: true,
      transform: true, // conversie automată a tipurilor
    }),
  );

  // Configurare Swagger / OpenAPI
  const enableSwagger =
    process.env.NODE_ENV !== 'production' || process.env.ENABLE_SWAGGER === 'true';
  if (enableSwagger) {
    const config = new DocumentBuilder()
      .setTitle('Distrident Medical API')
      .setDescription('API pentru platforma B2B de distribuție produse dentare')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api/docs', app, document);
  }

  const port = process.env.PORT ?? 3001;
  await app.listen(port, '0.0.0.0');
  console.log(`🚀 Backend pornit pe http://localhost:${port}`);
  if (enableSwagger) {
    console.log(`📚 Swagger disponibil la http://localhost:${port}/api/docs`);
  }
}
void bootstrap();
