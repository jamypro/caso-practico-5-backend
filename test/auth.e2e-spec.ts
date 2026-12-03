import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { Account } from '../src/accounts/account.entity';
import { AccountsController } from '../src/accounts/accounts.controller';
import { AccountsService } from '../src/accounts/accounts.service';
import { CuentaNumeroGenerator } from '../src/accounts/generators/cuenta-numero.generator';
import { AuthController } from '../src/auth/auth.controller';
import { AuthService } from '../src/auth/auth.service';
import { Rol } from '../src/common/enums/rol.enum';
import { JwtStrategy } from '../src/common/guards/jwt.strategy';
import { User } from '../src/users/user.entity';

describe('Auth (e2e)', () => {
  const JWT_SECRET = 'secret-de-prueba-e2e';
  let app: INestApplication<App>;

  // Almacenes en memoria compartidos por los repositorios mockeados.
  let nextUserId: number;
  let nextAccountId: number;
  let usersById: Map<number, Record<string, unknown>>;
  let usersByEmail: Map<string, Record<string, unknown>>;
  let accountsById: Map<number, Record<string, unknown>>;
  let accountsByUserId: Map<number, Record<string, unknown>>;
  let accountsByNumero: Map<string, Record<string, unknown>>;

  const userRepoMock = {
    create: (data: Record<string, unknown>) => data,
    save: async (user: Record<string, unknown>) => {
      if (!user.id) {
        user.id = nextUserId++;
      }
      usersById.set(user.id as number, user);
      usersByEmail.set(user.email as string, user);
      return user;
    },
    findOne: async ({ where }: { where: Record<string, unknown> }) => {
      if (where?.email !== undefined) {
        return usersByEmail.get(where.email as string) ?? null;
      }
      return null;
    },
  };

  const accountRepoMock = {
    create: (data: Record<string, unknown>) => ({
      ...data,
      userId: (data.user as { id: number })?.id,
    }),
    save: async (account: Record<string, unknown>) => {
      if (!account.id) {
        account.id = nextAccountId++;
      }
      accountsById.set(account.id as number, account);
      accountsByUserId.set(account.userId as number, account);
      accountsByNumero.set(account.numeroCuenta as string, account);
      return account;
    },
    findOne: async ({ where }: { where: Record<string, unknown> }) => {
      if (where?.numeroCuenta !== undefined) {
        return accountsByNumero.get(where.numeroCuenta as string) ?? null;
      }
      const userId = (where?.user as { id?: number })?.id;
      if (userId !== undefined) {
        return accountsByUserId.get(userId) ?? null;
      }
      return null;
    },
    find: async () => Array.from(accountsById.values()),
  };

  const manager = {
    getRepository: jest.fn((entity: unknown) =>
      entity === User ? userRepoMock : accountRepoMock,
    ),
  };

  const dataSourceMock = {
    transaction: jest.fn(
      async (cb: (m: typeof manager) => Promise<unknown>) => cb(manager),
    ),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    nextUserId = 1;
    nextAccountId = 1;
    usersById = new Map();
    usersByEmail = new Map();
    accountsById = new Map();
    accountsByUserId = new Map();
    accountsByNumero = new Map();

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
      controllers: [AuthController, AccountsController],
      providers: [
        AuthService,
        AccountsService,
        CuentaNumeroGenerator,
        JwtStrategy,
        { provide: ConfigService, useValue: configService },
        { provide: EventEmitter2, useValue: { emit: jest.fn() } },
        { provide: DataSource, useValue: dataSourceMock },
        { provide: getRepositoryToken(User), useValue: userRepoMock },
        { provide: getRepositoryToken(Account), useValue: accountRepoMock },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('registro → login → GET /accounts/me con el token', async () => {
    const registro = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        nombre: 'Ana Martínez',
        email: 'ana@example.com',
        password: 'claveSegura123',
      })
      .expect(201);

    // La respuesta del registro no expone el hash de la contraseña.
    expect(registro.body).toMatchObject({
      nombre: 'Ana Martínez',
      email: 'ana@example.com',
      rol: Rol.USUARIO,
      saldo: 0,
    });
    expect(registro.body.numeroCuenta).toEqual(expect.any(String));
    expect(registro.body).not.toHaveProperty('password');

    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'ana@example.com', password: 'claveSegura123' })
      .expect(201);

    const token = login.body.accessToken as string;
    expect(token).toEqual(expect.any(String));

    await request(app.getHttpServer())
      .get('/accounts/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
      .expect({
        numeroCuenta: registro.body.numeroCuenta,
        saldo: 0,
      });
  });

  it('registro duplicado devuelve 409', async () => {
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        nombre: 'Ana Martínez',
        email: 'ana@example.com',
        password: 'claveSegura123',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        nombre: 'Otra Ana',
        email: 'ana@example.com',
        password: 'claveSegura456',
      })
      .expect(409);
  });

  it('un USUARIO recibe 403 en una ruta de ADMIN', async () => {
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        nombre: 'Ana Martínez',
        email: 'ana@example.com',
        password: 'claveSegura123',
      })
      .expect(201);

    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'ana@example.com', password: 'claveSegura123' })
      .expect(201);

    await request(app.getHttpServer())
      .get('/accounts')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .expect(403);
  });

  it('login con credenciales inválidas devuelve 401', async () => {
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        nombre: 'Ana Martínez',
        email: 'ana@example.com',
        password: 'claveSegura123',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'ana@example.com', password: 'claveIncorrecta' })
      .expect(401);
  });
});
