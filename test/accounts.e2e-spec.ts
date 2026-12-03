import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AccountsController } from '../src/accounts/accounts.controller';
import { AccountsService } from '../src/accounts/accounts.service';
import { Rol } from '../src/common/enums/rol.enum';
import { JwtStrategy } from '../src/common/guards/jwt.strategy';

describe('AccountsController (e2e)', () => {
  const JWT_SECRET = 'secret-de-prueba-e2e';
  let app: INestApplication<App>;
  let jwtService: JwtService;

  const accountsServiceMock = {
    obtenerCuentaDelUsuario: jest.fn(),
    listar: jest.fn(),
  };

  const firmarToken = (rol: Rol, userId = 7) =>
    jwtService.sign({ sub: userId, email: 'ana@example.com', rol });

  beforeEach(async () => {
    jest.clearAllMocks();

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
      controllers: [AccountsController],
      providers: [
        JwtStrategy,
        { provide: ConfigService, useValue: configService },
        { provide: AccountsService, useValue: accountsServiceMock },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    jwtService = moduleRef.get(JwtService);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('GET /accounts/me devuelve numero_cuenta y saldo del usuario del token', async () => {
    accountsServiceMock.obtenerCuentaDelUsuario.mockResolvedValue({
      numeroCuenta: '3182947561',
      saldo: 50000,
    });

    const token = firmarToken(Rol.USUARIO, 7);

    await request(app.getHttpServer())
      .get('/accounts/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
      .expect({ numeroCuenta: '3182947561', saldo: 50000 });

    expect(accountsServiceMock.obtenerCuentaDelUsuario).toHaveBeenCalledWith(7);
  });

  it('GET /accounts/me devuelve 401 sin token', async () => {
    await request(app.getHttpServer()).get('/accounts/me').expect(401);
  });

  it('GET /accounts devuelve 403 para un usuario con rol USUARIO', async () => {
    const token = firmarToken(Rol.USUARIO, 7);

    await request(app.getHttpServer())
      .get('/accounts')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);

    expect(accountsServiceMock.listar).not.toHaveBeenCalled();
  });

  it('GET /accounts devuelve el listado para ADMIN', async () => {
    accountsServiceMock.listar.mockResolvedValue([
      { id: 1, userId: 7, numeroCuenta: '3182947561', saldo: 50000 },
    ]);

    const token = firmarToken(Rol.ADMIN, 1);

    await request(app.getHttpServer())
      .get('/accounts')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
      .expect([
        { id: 1, userId: 7, numeroCuenta: '3182947561', saldo: 50000 },
      ]);

    expect(accountsServiceMock.listar).toHaveBeenCalled();
  });
});
