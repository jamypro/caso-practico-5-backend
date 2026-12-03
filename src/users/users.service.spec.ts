import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Rol } from '../common/enums/rol.enum';
import { User } from './user.entity';
import { UsersService } from './users.service';

describe('UsersService', () => {
  let service: UsersService;

  const repositoryMock = {
    findOne: jest.fn(),
    find: jest.fn(),
    count: jest.fn(),
    save: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: getRepositoryToken(User), useValue: repositoryMock },
      ],
    }).compile();

    service = module.get(UsersService);
  });

  describe('obtenerPerfil', () => {
    it('devuelve el perfil sin exponer la contraseña', async () => {
      const usuario = {
        id: 7,
        nombre: 'Ana Martínez',
        email: 'ana@example.com',
        password: 'hash-secreto',
        rol: Rol.USUARIO,
      };
      repositoryMock.findOne.mockResolvedValue(usuario);

      const resultado = await service.obtenerPerfil(7);

      expect(resultado).toEqual({
        id: 7,
        nombre: 'Ana Martínez',
        email: 'ana@example.com',
        rol: Rol.USUARIO,
      });
      expect(resultado).not.toHaveProperty('password');
      expect(repositoryMock.findOne).toHaveBeenCalledWith({
        where: { id: 7 },
      });
    });

    it('lanza 404 cuando el usuario no existe', async () => {
      repositoryMock.findOne.mockResolvedValue(null);

      await expect(service.obtenerPerfil(99)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('listar', () => {
    it('lista los usuarios ordenados por id ascendente sin password', async () => {
      repositoryMock.find.mockResolvedValue([
        {
          id: 1,
          nombre: 'Admin',
          email: 'admin@example.com',
          password: 'hash-admin',
          rol: Rol.ADMIN,
        },
      ]);

      const resultado = await service.listar();

      expect(resultado).toEqual([
        {
          id: 1,
          nombre: 'Admin',
          email: 'admin@example.com',
          rol: Rol.ADMIN,
        },
      ]);
      expect(resultado[0]).not.toHaveProperty('password');
      expect(repositoryMock.find).toHaveBeenCalledWith({
        order: { id: 'ASC' },
      });
    });
  });

  describe('cambiarRol', () => {
    it('lanza 404 si el usuario no existe', async () => {
      repositoryMock.findOne.mockResolvedValue(null);

      await expect(service.cambiarRol(99, Rol.USUARIO, 1)).rejects.toThrow(
        NotFoundException,
      );

      expect(repositoryMock.count).not.toHaveBeenCalled();
      expect(repositoryMock.save).not.toHaveBeenCalled();
    });

    it('impide que el único ADMIN se quite el rol a sí mismo (400)', async () => {
      repositoryMock.findOne.mockResolvedValue({
        id: 1,
        nombre: 'Admin',
        email: 'admin@example.com',
        rol: Rol.ADMIN,
      });
      repositoryMock.count.mockResolvedValue(1);

      await expect(service.cambiarRol(1, Rol.USUARIO, 1)).rejects.toThrow(
        BadRequestException,
      );

      expect(repositoryMock.count).toHaveBeenCalledWith({
        where: { rol: Rol.ADMIN },
      });
      expect(repositoryMock.save).not.toHaveBeenCalled();
    });

    it('permite a un ADMIN quitarse el rol si hay otros administradores', async () => {
      const usuario = {
        id: 1,
        nombre: 'Admin',
        email: 'admin@example.com',
        rol: Rol.ADMIN,
      };
      repositoryMock.findOne.mockResolvedValue(usuario);
      repositoryMock.count.mockResolvedValue(2);
      repositoryMock.save.mockImplementation(async (u: typeof usuario) => u);

      const resultado = await service.cambiarRol(1, Rol.USUARIO, 1);

      expect(repositoryMock.count).toHaveBeenCalledWith({
        where: { rol: Rol.ADMIN },
      });
      expect(repositoryMock.save).toHaveBeenCalledWith(
        expect.objectContaining({ rol: Rol.USUARIO }),
      );
      expect(resultado).toMatchObject({ id: 1, rol: Rol.USUARIO });
      expect(resultado).not.toHaveProperty('password');
    });

    it('permite a un ADMIN cambiar el rol de otro usuario sin contar admins', async () => {
      const usuario = {
        id: 5,
        nombre: 'Usuario',
        email: 'usuario@example.com',
        rol: Rol.USUARIO,
      };
      repositoryMock.findOne.mockResolvedValue(usuario);
      repositoryMock.save.mockImplementation(async (u: typeof usuario) => u);

      const resultado = await service.cambiarRol(5, Rol.ADMIN, 1);

      expect(repositoryMock.count).not.toHaveBeenCalled();
      expect(repositoryMock.save).toHaveBeenCalledWith(
        expect.objectContaining({ rol: Rol.ADMIN }),
      );
      expect(resultado).toMatchObject({ id: 5, rol: Rol.ADMIN });
    });
  });
});
