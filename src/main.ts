import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { AppModule, ObserveInstrument } from './app.module.js';
import {SwaggerModule,DocumentBuilder} from '@nestjs/swagger';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    instrument: ObserveInstrument,
    rawBody: true,
  });

  // Render (and any load balancer) sits in front of the app: without this every
  // client shares the proxy's IP and the rate limiter blocks them all together.
  app.set('trust proxy', 1);
  app.enableShutdownHooks();
  app.use(helmet());
  app.setGlobalPrefix('api/v1');
  app.enableCors({
    // Browsers send the Origin without a trailing slash or spaces, and CORS
    // needs an exact match, so normalize what was configured.
    origin: (process.env.FRONTEND_ORIGIN ?? 'http://localhost:4200')
      .split(',')
      .map((o) => o.trim().replace(/\/+$/, ''))
      .filter(Boolean),
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
const swaggerBuilder=new DocumentBuilder().setTitle('Api Documentation').setDescription('The Api description').setVersion('1.0').addBearerAuth().build();
const documentFactory = ()=>SwaggerModule.createDocument(app,swaggerBuilder);
SwaggerModule.setup('api/docs',app,documentFactory)
console.log('swagger docs at',`http://localhost:${process.env.PORT}/api/docs`)
  await app.listen(process.env.PORT ?? 3000, '0.0.0.0');
  // Keep idle connections open longer than the load balancer does, or it
  // occasionally reuses a closed one and answers 502.
  const server = app.getHttpServer();
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
}
await bootstrap();
