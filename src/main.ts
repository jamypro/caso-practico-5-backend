import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { corsOrigins } from './config/cors.config';
import { trustProxySetting } from './config/trust-proxy.config';
import { SocketIoAdapter } from './websockets/socket-io.adapter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  const configService = app.get(ConfigService);

  // WebSockets (RF-01 / RF-02): misma lista de orígenes CORS que la API REST.
  app.useWebSocketAdapter(new SocketIoAdapter(app, configService));

  const trustProxy = trustProxySetting(
    configService.get<string>('TRUST_PROXY'),
  );
  if (trustProxy !== undefined) {
    app.getHttpAdapter().getInstance().set('trust proxy', trustProxy);
  }

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.enableCors({
    origin: corsOrigins(configService.getOrThrow<string>('CORS_ORIGIN')),
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    allowedHeaders: ['Authorization', 'Content-Type'],
  });

  const config = new DocumentBuilder()
    .setTitle('PayFlow API')
    .setDescription('API REST del backend PayFlow (NestJS + MySQL)')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  const port = configService.get<number>('PORT') ?? 3000;
  await app.listen(port);
  Logger.log(
    `PayFlow está escuchando en http://localhost:${port}`,
    'Bootstrap',
  );
}
void bootstrap();