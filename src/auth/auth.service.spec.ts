import {
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { DataSource } from 'typeorm';
import { AccountsService } from '../accounts/accounts.service';
import { Rol } from '../common/enums/rol.enum';
import { USUARIO_REGISTRADO } from '../common/events/eventos';
import { User } from '../users/user.entity';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';

jest.mock('bcrypt', () => ({
  hash: jest.fn(),
  compare: jest.fn(),
}));

describe('AuthService', () => {
  let service: AuthService;

  const usersRepositoryMock = {
    findOne: jest.fn(),
  };

  const accountsServiceMock = {
    crearCuentaParaUsuario: jest.fn(),
  };

  const jwtServiceMock = {
    signAsync: jest.fn(),
  };

  const eventEmitterMock = {
    emit: jest.fn(),
  };

  const dataSourceMock = {
    transaction: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: getRepositoryToken(User), useValue: usersRepositoryMock },
        { provide: AccountsService, useValue: accountsServiceMock },
        { provide: JwtService, useValue: jwtServiceMock },
        { provide: EventEmitter2, useValue: eventEmitterMock },
        { provide: DataSource, useValue: dataSourceMock },
      ],
    }).compile();

    service = module.get(AuthService);
  });

  const registroDto = (): RegisterDto => ({
    nombre: 'Ana Martínez',
    email: 'Ana@Example.com',
    password: 'claveSegura123',
  });

  describe('register', () => {
    it('lanza 409 (ConflictException) si el email ya existe', async () => {
      usersRepositoryMock.findOne.mockResolvedValue({ id: 1 });

      await expect(service.register(registroDto())).rejects.toThrow(
        ConflictException,
      );
      expect(usersRepositoryMock.findOne).toHaveBeenCalledWith({
        where: { email: 'ana@example.com' },
      });
      expect(dataSourceMock.transaction).not.toHaveBeenCalled();
    });

    it('revierte la creación del usuario si falla la creación de la cuenta', async () => {
      usersRepositoryMock.findOne.mockResolvedValue(null);
      (bcrypt.hash as jest.Mock).mockResolvedValue('hash-de-prueba');

      const userRepo = {
        create: jest.fn((data) => data),
        save: jest.fn().mockResolvedValue({
          id: 42,
          nombre: 'Ana Martínez',
          email: 'ana@example.com',
          rol: Rol.USUARIO,
        }),
      };
      const manager = { getRepository: jest.fn(() => userRepo) };
      dataSourceMock.transaction.mockImplementation(async (cb) => cb(manager));

      accountsServiceMock.crearCuentaParaUsuario.mockRejectedValue(
        new Error('No se pudo crear la cuenta'),
      );

      await expect(service.register(registroDto())).rejects.toThrow(
        'No se pudo crear la cuenta',
      );

      // El usuario y la cuenta comparten el MISMO manager (misma transacción):
      // si la cuenta falla, TypeORM revierte también al usuario.
      expect(dataSourceMock.transaction).toHaveBeenCalled();
      expect(accountsServiceMock.crearCuentaParaUsuario).toHaveBeenCalledWith(
        manager,
        42,
      );
      // El evento solo se emite tras el COMMIT; al fallar no se emite nada.
      expect(eventEmitterMock.emit).not.toHaveBeenCalled();
    });

    it('emite USUARIO_REGISTRADO después de crear usuario y cuenta', async () => {
      usersRepositoryMock.findOne.mockResolvedValue(null);
      (bcrypt.hash as jest.Mock).mockResolvedValue('hash-de-prueba');

      const userRepo = {
        create: jest.fn((data) => data),
        save: jest.fn().mockResolvedValue({
          id: 42,
          nombre: 'Ana Martínez',
          email: 'ana@example.com',
          rol: Rol.USUARIO,
        }),
      };
      const manager = { getRepository: jest.fn(() => userRepo) };
      dataSourceMock.transaction.mockImplementation(async (cb) => cb(manager));
      accountsServiceMock.crearCuentaParaUsuario.mockResolvedValue({
        numeroCuenta: '3182947561',
        saldo: 0,
      });

      const resultado = await service.register(registroDto());

      expect(resultado).toEqual({
        id: 42,
        nombre: 'Ana Martínez',
        email: 'ana@example.com',
        rol: Rol.USUARIO,
        numeroCuenta: '3182947561',
        saldo: 0,
      });
      expect(eventEmitterMock.emit).toHaveBeenCalledWith(USUARIO_REGISTRADO, {
        userId: 42,
        nombre: 'Ana Martínez',
        email: 'ana@example.com',
        numeroCuenta: '3182947561',
      });
      // La respuesta nunca incluye el password.
      expect(resultado).not.toHaveProperty('password');
    });
  });

  describe('login', () => {
    it('devuelve un token JWT con credenciales válidas', async () => {
      usersRepositoryMock.findOne.mockResolvedValue({
        id: 42,
        email: 'ana@example.com',
        password: 'hash-de-prueba',
        rol: Rol.USUARIO,
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      jwtServiceMock.signAsync.mockResolvedValue('token-firmado');

      await expect(
        service.login({ email: 'Ana@Example.com', password: 'claveSegura123' }),
      ).resolves.toEqual({ accessToken: 'token-firmado' });

      expect(bcrypt.compare).toHaveBeenCalledWith(
        'claveSegura123',
        'hash-de-prueba',
      );
      expect(jwtServiceMock.signAsync).toHaveBeenCalledWith({
        sub: 42,
        email: 'ana@example.com',
        rol: Rol.USUARIO,
      });
    });

    it('lanza 401 con mensaje genérico si las credenciales son inválidas', async () => {
      usersRepositoryMock.findOne.mockResolvedValue({
        id: 42,
        email: 'ana@example.com',
        password: 'hash-de-prueba',
        rol: Rol.USUARIO,
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(
        service.login({ email: 'ana@example.com', password: 'incorrecta' }),
      ).rejects.toThrow(UnauthorizedException);

      expect(jwtServiceMock.signAsync).not.toHaveBeenCalled();
    });

    it('lanza 401 con mensaje genérico si el usuario no existe', async () => {
      usersRepositoryMock.findOne.mockResolvedValue(null);

      await expect(
        service.login({ email: 'nadie@example.com', password: 'cualquiera123' }),
      ).rejects.toThrow(UnauthorizedException);
      expect(bcrypt.compare).not.toHaveBeenCalled();
    });
  });
});
