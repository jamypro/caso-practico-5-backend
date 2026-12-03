import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { Account } from '../src/accounts/account.entity';
import { AccountsService } from '../src/accounts/accounts.service';
import { CuentaNumeroGenerator } from '../src/accounts/generators/cuenta-numero.generator';
import { AuthController } from '../src/auth/auth.controller';
import { AuthService } from '../src/auth/auth.service';
import { Rol } from '../src/common/enums/rol.enum';
import { TipoTransaccion } from '../src/common/enums/tipo-transaccion.enum';
import { JwtStrategy } from '../src/common/guards/jwt.strategy';
import { ReferenciaGenerator } from '../src/common/utils/referencia.generator';
import { TransactionsController } from '../src/transactions/transactions.controller';
import { TransactionsService } from '../src/transactions/transactions.service';
import { Transaction } from '../src/transactions/transaction.entity';
import { User } from '../src/users/user.entity';
import { FakeDb } from './helpers/fake-db';

/**
 * E2E del flujo completo (Fase 6): registro → login → depósito (ADMIN) →
 * transferencia → historial → comprobante, contra la base de datos falsa en
 * memoria y los servicios reales (sin MySQL).
 */
describe('Flujo completo (e2e)', () => {
  const JWT_SECRET = 'secret-de-prueba-e2e';

  let app: INestApplication<App>;
  let db: FakeDb;

  beforeEach(async () => {
    db = new FakeDb();

    // ADMIN inicial (seed): usuario con contraseña hasheada de verdad.
    const adminPasswordHash = await bcrypt.hash('admin123', 10);
    db.seedUser({
      id: 1,
      nombre: 'Admin Uno',
      email: 'admin@example.com',
      password: adminPasswordHash,
      rol: Rol.ADMIN,
    });

    const configService = {
      getOrThrow: jest.fn((key: string) => {
        if (key === 'JWT_SECRET') {
          return JWT_SECRET;
        }
        throw new Error(`Variable no esperada: ${key}`);
      }),
    };

    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({
          secret: JWT_SECRET,
          signOptions: { expiresIn: '1h' },
        }),
      ],
      controllers: [AuthController, TransactionsController],
      providers: [
        AuthService,
        AccountsService,
        TransactionsService,
        CuentaNumeroGenerator,
        ReferenciaGenerator,
        JwtStrategy,
        { provide: ConfigService, useValue: configService },
        { provide: EventEmitter2, useValue: { emit: jest.fn() } },
        { provide: DataSource, useValue: db.asDataSource() },
        { provide: getRepositoryToken(User), useValue: db.repositoryFor(User) },
        { provide: getRepositoryToken(Account), useValue: db.repositoryFor(Account) },
        {
          provide: getRepositoryToken(Transaction),
          useValue: db.repositoryFor(Transaction),
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication();

    // Mismo ValidationPipe global que main.ts (necesario para los defaults de
    // paginación de GET /transactions/historial: page=1, limit=10).
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );

    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('registro → login → depósito (ADMIN) → transferencia → historial → comprobante', async () => {
    // 1) Registro del titular A (USUARIO) y del destinatario B.
    const registroA = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        nombre: 'Ana Martínez',
        email: 'ana@example.com',
        password: 'claveSegura123',
      })
      .expect(201);
    const numeroCuentaA = registroA.body.numeroCuenta as string;
    expect(registroA.body.saldo).toBe(0);

    const registroB = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        nombre: 'Luis Pérez',
        email: 'luis@example.com',
        password: 'claveSegura456',
      })
      .expect(201);
    const numeroCuentaB = registroB.body.numeroCuenta as string;

    // 2) Login del titular A y del ADMIN.
    const loginA = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'ana@example.com', password: 'claveSegura123' })
      .expect(201);
    const tokenA = loginA.body.accessToken as string;

    const loginAdmin = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'admin@example.com', password: 'admin123' })
      .expect(201);
    const tokenAdmin = loginAdmin.body.accessToken as string;

    // 3) Depósito del ADMIN a la cuenta de A.
    const deposito = await request(app.getHttpServer())
      .post('/transactions/deposito')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ numeroCuenta: numeroCuentaA, monto: 50000 })
      .expect(201);
    expect(deposito.body.nuevoSaldo).toBe(50000);
    expect(deposito.body.tipo).toBe(TipoTransaccion.DEPOSITO);

    // 4) Transferencia de A hacia B.
    const transferencia = await request(app.getHttpServer())
      .post('/transactions/transferencia')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ numeroCuentaDestino: numeroCuentaB, monto: 20000 })
      .expect(201);
    expect(transferencia.body.nuevoSaldo).toBe(30000);
    const referenciaTransferencia = transferencia.body.referencia as string;

    // 5) Historial de A: depósito (como destino) + transferencia (como origen).
    const historial = await request(app.getHttpServer())
      .get('/transactions/historial')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(historial.body.total).toBe(2);
    expect(historial.body.data).toHaveLength(2);
    const referencias = historial.body.data.map(
      (movimiento: { referencia: string }) => movimiento.referencia,
    );
    expect(referencias).toContain(deposito.body.referencia);
    expect(referencias).toContain(referenciaTransferencia);

    // 6) Comprobante de la transferencia por referencia.
    const comprobante = await request(app.getHttpServer())
      .get(`/transactions/${referenciaTransferencia}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(comprobante.body).toMatchObject({
      referencia: referenciaTransferencia,
      tipo: TipoTransaccion.TRANSFERENCIA,
      monto: 20000,
      numeroCuentaOrigen: numeroCuentaA,
      numeroCuentaDestino: numeroCuentaB,
      saldoOrigenResultante: 30000,
      saldoDestinoResultante: 20000,
    });

    // Verificación adicional contra el estado real de la BD falsa.
    const cuentaA = Array.from(db.accounts.values()).find(
      (a) => a.numeroCuenta === numeroCuentaA,
    );
    const cuentaB = Array.from(db.accounts.values()).find(
      (a) => a.numeroCuenta === numeroCuentaB,
    );
    expect(cuentaA?.saldo).toBe(30000);
    expect(cuentaB?.saldo).toBe(20000);
    expect(db.transactions.size).toBe(2);
  });
});
