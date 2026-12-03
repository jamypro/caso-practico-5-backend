import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { Rol } from '../src/common/enums/rol.enum';
import { JwtStrategy } from '../src/common/guards/jwt.strategy';
import { User } from '../src/users/user.entity';
import { UsersController } from '../src/users/users.controller';
import { UsersService } from '../src/users/users.service';

describe('Users (e2e)', () => {
  const JWT_SECRET = 'secret-de-prueba-e2e';
  let app: INestApplication<App>;
  let jwtService: JwtService;
  let usuarios: Array<Record<string, unknown>>;

  const repositoryMock = {
    findOne: jest.fn(
      async ({ where }: { where: { id: number } }) =>
        usuarios.find((u) => u.id === where.id) ?? null,
    ),
    find: jest.fn(async () => usuarios),
    count: jest.fn(
      async () => usuarios.filter((u) => u.rol === Rol.ADMIN).length,
    ),
    save: jest.fn(async (usuario: Record<string, unknown>) => {
      const indice = usuarios.findIndex((u) => u.id === usuario.id);
      if (indice >= 0) {
        usuarios[indice] = { ...usuarios[indice], ...usuario };
        return usuarios[indice];
      }
      return usuario;
    }),
  };

  const firmarToken = (rol: Rol, userId = 7) =>
    jwtService.sign({ sub: userId, email: 'ana@example.com', rol });

  beforeEach(async () => {
    jest.clearAllMocks();

    usuarios = [
      {
        id: 1,
        nombre: 'Admin Uno',
        email: 'admin@example.com',
        password: 'hash-admin',
        rol: Rol.ADMIN,
      },
      {
        id: 7,
        nombre: 'Ana Martínez',
        email: 'ana@example.com',
        password: 'hash-ana',
        rol: Rol.USUARIO,
      },
    ];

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
      controllers: [UsersController],
      providers: [
        UsersService,
        JwtStrategy,
        { provide: ConfigService, useValue: configService },
        { provide: getRepositoryToken(User), useValue: repositoryMock },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    jwtService = moduleRef.get(JwtService);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('GET /users/me devuelve el perfil del token sin exponer password', async () => {
    const token = firmarToken(Rol.USUARIO, 7);

    const res = await request(app.getHttpServer())
      .get('/users/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(res.body).toMatchObject({
      id: 7,
      nombre: 'Ana Martínez',
      email: 'ana@example.com',
      rol: Rol.USUARIO,
    });
    expect(res.body).not.toHaveProperty('password');
  });

  it('GET /users/me devuelve 401 sin token', async () => {
    await request(app.getHttpServer()).get('/users/me').expect(401);
  });

  it('GET /users devuelve 403 para un usuario con rol USUARIO', async () => {
    const token = firmarToken(Rol.USUARIO, 7);

    await request(app.getHttpServer())
      .get('/users')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);

    expect(repositoryMock.find).not.toHaveBeenCalled();
  });

  it('GET /users devuelve el listado para ADMIN sin exponer password', async () => {
    const token = firmarToken(Rol.ADMIN, 1);

    const res = await request(app.getHttpServer())
      .get('/users')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(res.body).toHaveLength(2);
    for (const usuario of res.body) {
      expect(usuario).not.toHaveProperty('password');
    }
    expect(res.body[0]).toMatchObject({ id: 1, rol: Rol.ADMIN });
  });

  it('PATCH /users/:id/rol devuelve 403 para un USUARIO', async () => {
    const token = firmarToken(Rol.USUARIO, 7);

    await request(app.getHttpServer())
      .patch('/users/1/rol')
      .set('Authorization', `Bearer ${token}`)
      .send({ rol: Rol.USUARIO })
      .expect(403);
  });

  it('PATCH /users/:id/rol permite a un ADMIN asignar rol sin exponer password', async () => {
    const token = firmarToken(Rol.ADMIN, 1);

    const res = await request(app.getHttpServer())
      .patch('/users/7/rol')
      .set('Authorization', `Bearer ${token}`)
      .send({ rol: Rol.ADMIN })
      .expect(200);

    expect(res.body).toMatchObject({ id: 7, rol: Rol.ADMIN });
    expect(res.body).not.toHaveProperty('password');
  });
});
