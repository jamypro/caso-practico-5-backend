import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test, TestingModule } from '@nestjs/testing';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import request from 'supertest';
import { App } from 'supertest/types';
import { AuthController } from '../src/auth/auth.controller';
import { AuthService } from '../src/auth/auth.service';
import { Rol } from '../src/common/enums/rol.enum';
import { TipoTransaccion } from '../src/common/enums/tipo-transaccion.enum';
import { JwtStrategy } from '../src/common/guards/jwt.strategy';
import { TransactionsController } from '../src/transactions/transactions.controller';
import { TransactionsService } from '../src/transactions/transactions.service';

describe('Rate limiting (e2e)', () => {
  const JWT_SECRET = 'secret-de-prueba-e2e';

  let app: INestApplication<App>;
  let jwtService: JwtService;

  beforeEach(async () => {
    const configService = {
      getOrThrow: jest.fn((key: string) => {
        if (key === 'JWT_SECRET') {
          return JWT_SECRET;
        }
        throw new Error(`Variable no esperada: ${key}`);
      }),
    };

    const authService = {
      login: jest.fn().mockResolvedValue({ accessToken: 'token-de-prueba' }),
    };

    const transactionsService = {
      depositar: jest.fn().mockResolvedValue({
        tipo: TipoTransaccion.DEPOSITO,
        monto: 50000,
        referencia: 'PF-2026-000001',
        nuevoSaldo: 150000,
        fecha: new Date(),
      }),
    };

    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [
        // Mismo límite global que AppModule (60 por minuto). Las rutas con
        // @Throttle lo sobrescriben con 5 y 10 respectivamente.
        ThrottlerModule.forRoot([{ ttl: 60000, limit: 60 }]),
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({
          secret: JWT_SECRET,
          signOptions: { expiresIn: '1h' },
        }),
      ],
      controllers: [AuthController, TransactionsController],
      providers: [
        { provide: APP_GUARD, useClass: ThrottlerGuard },
        { provide: ConfigService, useValue: configService },
        { provide: AuthService, useValue: authService },
        { provide: TransactionsService, useValue: transactionsService },
        JwtStrategy,
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
    jwtService = moduleRef.get(JwtService);
  });

  afterEach(async () => {
    await app.close();
  });

  async function firmarToken(rol: Rol): Promise<string> {
    return jwtService.signAsync({ sub: 1, email: 'admin@example.com', rol });
  }

  it('tráfico normal responde bien', async () => {
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'ana@example.com', password: 'claveSegura123' })
      .expect(201);

    const token = await firmarToken(Rol.ADMIN);
    await request(app.getHttpServer())
      .post('/transactions/deposito')
      .set('Authorization', `Bearer ${token}`)
      .send({ numeroCuenta: '3182947561', monto: 50000 })
      .expect(201);
  });

  it('el sexto login seguido devuelve 429', async () => {
    for (let i = 0; i < 5; i += 1) {
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: 'ana@example.com', password: 'claveSegura123' })
        .expect(201);
    }

    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'ana@example.com', password: 'claveSegura123' })
      .expect(429);
  });

  it('la petición 11 a una ruta de transacciones devuelve 429', async () => {
    const token = await firmarToken(Rol.ADMIN);

    for (let i = 0; i < 10; i += 1) {
      await request(app.getHttpServer())
        .post('/transactions/deposito')
        .set('Authorization', `Bearer ${token}`)
        .send({ numeroCuenta: '3182947561', monto: 50000 })
        .expect(201);
    }

    await request(app.getHttpServer())
      .post('/transactions/deposito')
      .set('Authorization', `Bearer ${token}`)
      .send({ numeroCuenta: '3182947561', monto: 50000 })
      .expect(429);
  });
});
