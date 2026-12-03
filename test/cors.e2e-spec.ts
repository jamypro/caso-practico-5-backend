import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppController } from '../src/app.controller';
import { AppService } from '../src/app.service';
import { corsOrigins } from '../src/config/cors.config';

describe('CORS (e2e)', () => {
  // Se incluye un espacio tras la coma para verificar el recorte (trim).
  const CORS_ORIGIN = 'http://localhost:5173, https://app.payflow.example';

  let app: INestApplication<App>;

  beforeEach(async () => {
    const configServiceMock = {
      getOrThrow: jest.fn((key: string) => {
        if (key === 'CORS_ORIGIN') {
          return CORS_ORIGIN;
        }
        throw new Error(`Variable no esperada: ${key}`);
      }),
    };

    const moduleRef: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        AppService,
        { provide: ConfigService, useValue: configServiceMock },
      ],
    }).compile();

    app = moduleRef.createNestApplication();

    // Misma configuración que main.ts (RNF-02 / HU-06).
    const configService = app.get(ConfigService);
    app.enableCors({
      origin: corsOrigins(configService.getOrThrow<string>('CORS_ORIGIN')),
      methods: ['GET', 'POST', 'PATCH', 'DELETE'],
      allowedHeaders: ['Authorization', 'Content-Type'],
    });

    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('un origen permitido recibe Access-Control-Allow-Origin coincidente', async () => {
    await request(app.getHttpServer())
      .get('/')
      .set('Origin', 'http://localhost:5173')
      .expect(200)
      .expect('Access-Control-Allow-Origin', 'http://localhost:5173');
  });

  it('un origen listado con espacios tras la coma se recorta y se permite', async () => {
    await request(app.getHttpServer())
      .get('/')
      .set('Origin', 'https://app.payflow.example')
      .expect(200)
      .expect('Access-Control-Allow-Origin', 'https://app.payflow.example');
  });

  it('un origen no listado no recibe Access-Control-Allow-Origin', async () => {
    await request(app.getHttpServer())
      .get('/')
      .set('Origin', 'https://malicioso.example')
      .expect(200)
      .expect((res) => {
        expect(res.headers['access-control-allow-origin']).toBeUndefined();
      });
  });

  it('el preflight OPTIONS devuelve solo los métodos y cabeceras permitidos', async () => {
    await request(app.getHttpServer())
      .options('/')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'PATCH')
      .set('Access-Control-Request-Headers', 'Authorization,Content-Type')
      .expect(204)
      .expect('Access-Control-Allow-Origin', 'http://localhost:5173')
      .expect('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE')
      .expect('Access-Control-Allow-Headers', 'Authorization,Content-Type');
  });
});
