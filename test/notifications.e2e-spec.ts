import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import * as nodemailer from 'nodemailer';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { Account } from '../src/accounts/account.entity';
import { AccountsService } from '../src/accounts/accounts.service';
import { CuentaNumeroGenerator } from '../src/accounts/generators/cuenta-numero.generator';
import { AuthController } from '../src/auth/auth.controller';
import { AuthService } from '../src/auth/auth.service';
import { Rol } from '../src/common/enums/rol.enum';
import { JwtStrategy } from '../src/common/guards/jwt.strategy';
import { ReferenciaGenerator } from '../src/common/utils/referencia.generator';
import { MailService } from '../src/notifications/mail.service';
import { NotificationsService } from '../src/notifications/notifications.service';
import { TransactionsController } from '../src/transactions/transactions.controller';
import { TransactionsService } from '../src/transactions/transactions.service';
import { Transaction } from '../src/transactions/transaction.entity';
import { User } from '../src/users/user.entity';
import { FakeDb } from './helpers/fake-db';

jest.mock('nodemailer', () => {
  const sendMail = jest.fn();
  return {
    createTransport: jest.fn().mockReturnValue({ sendMail }),
    __sendMailMock: sendMail,
  };
});

const mockSendMail: jest.Mock = (
  nodemailer as unknown as { __sendMailMock: jest.Mock }
).__sendMailMock;

/**
 * E2E de notificaciones (HU-03 y HU-04): los listeners reales con el SMTP
 * mockeado, contra la base de datos falsa en memoria y los servicios reales.
 */
describe('Notificaciones (e2e) - HU-03 / HU-04', () => {
  const JWT_SECRET = 'secret-de-prueba-notificaciones';

  let app: INestApplication<App>;
  let db: FakeDb;

  const esperarCola = (): Promise<void> =>
    new Promise((resolve) => setImmediate(resolve));

  beforeEach(async () => {
    jest.clearAllMocks();
    mockSendMail.mockReset();

    db = new FakeDb();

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
        const valores: Record<string, string | number> = {
          JWT_SECRET,
          SMTP_HOST: 'smtp.example.com',
          SMTP_PORT: 587,
          SMTP_USER: 'usuario',
          SMTP_PASS: 'clave',
          MAIL_FROM: 'PayFlow <no-reply@payflow.example>',
        };
        if (key in valores) {
          return valores[key];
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
        EventEmitterModule.forRoot(),
      ],
      controllers: [AuthController, TransactionsController],
      providers: [
        AuthService,
        AccountsService,
        TransactionsService,
        NotificationsService,
        MailService,
        CuentaNumeroGenerator,
        ReferenciaGenerator,
        JwtStrategy,
        { provide: ConfigService, useValue: configService },
        { provide: DataSource, useValue: db.asDataSource() },
        { provide: getRepositoryToken(User), useValue: db.repositoryFor(User) },
        {
          provide: getRepositoryToken(Account),
          useValue: db.repositoryFor(Account),
        },
        {
          provide: getRepositoryToken(Transaction),
          useValue: db.repositoryFor(Transaction),
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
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

  it('HU-03: el registro dispara el correo de bienvenida al email del usuario', async () => {
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        nombre: 'Ana Martínez',
        email: 'ana@example.com',
        password: 'claveSegura123',
      })
      .expect(201);

    await esperarCola();

    expect(mockSendMail).toHaveBeenCalledTimes(1);
    const correo = mockSendMail.mock.calls[0][0];
    expect(correo.to).toBe('ana@example.com');
    expect(correo.from).toContain('PayFlow');
    expect(correo.html).toContain('Ana Martínez');
    expect(correo.html).toContain('Activa');
  });

  it('HU-03: con SMTP caído el registro sigue respondiendo 201 y el error queda en logs', async () => {
    mockSendMail.mockRejectedValueOnce(new Error('SMTP caído'));

    const errorSpy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);

    await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        nombre: 'Ana Martínez',
        email: 'ana@example.com',
        password: 'claveSegura123',
      })
      .expect(201);

    await esperarCola();

    expect(mockSendMail).toHaveBeenCalledTimes(1);
    expect(errorSpy).toHaveBeenCalled();
    const mensajes = errorSpy.mock.calls
      .map((call) => String(call[0]))
      .join(' ');
    expect(mensajes).toContain('Error al enviar correo');

    errorSpy.mockRestore();
  });

  it('HU-04: el comprobante usa la misma referencia que queda en la BD', async () => {
    const registroA = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        nombre: 'Ana Martínez',
        email: 'ana@example.com',
        password: 'claveSegura123',
      })
      .expect(201);
    const numeroCuentaA = registroA.body.numeroCuenta as string;

    await esperarCola();
    mockSendMail.mockClear();

    const loginAdmin = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'admin@example.com', password: 'admin123' })
      .expect(201);
    const tokenAdmin = loginAdmin.body.accessToken as string;

    const deposito = await request(app.getHttpServer())
      .post('/transactions/deposito')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ numeroCuenta: numeroCuentaA, monto: 50000 })
      .expect(201);

    await esperarCola();

    const referencia = deposito.body.referencia as string;
    const enBd = Array.from(db.transactions.values()).find(
      (t) => t.referencia === referencia,
    );
    expect(enBd).toBeDefined();

    expect(mockSendMail).toHaveBeenCalledTimes(1);
    const correo = mockSendMail.mock.calls[0][0];
    expect(correo.to).toBe('ana@example.com');
    expect(correo.html).toContain(referencia);
  });

  it('HU-04: una operación rechazada no genera correo', async () => {
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        nombre: 'Ana Martínez',
        email: 'ana@example.com',
        password: 'claveSegura123',
      })
      .expect(201);

    await esperarCola();
    mockSendMail.mockClear();

    const loginA = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'ana@example.com', password: 'claveSegura123' })
      .expect(201);
    const tokenA = loginA.body.accessToken as string;

    await request(app.getHttpServer())
      .post('/transactions/retiro')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ monto: 100 })
      .expect(400);

    await esperarCola();

    expect(mockSendMail).not.toHaveBeenCalled();
  });
});
