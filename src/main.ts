import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import { AppModule, ObserveInstrument } from './app.module.js';
import {SwaggerModule,DocumentBuilder} from '@nestjs/swagger';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
    rawBody: true,
  });

  app.use(helmet());
  app.setGlobalPrefix('api/v1');
  app.enableCors({
    origin: (process.env.FRONTEND_ORIGIN ?? 'http://localhost:4200').split(','),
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
  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
