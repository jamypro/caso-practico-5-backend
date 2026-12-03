import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { EntityManager } from 'typeorm';
import { Account } from './account.entity';
import { AccountsService } from './accounts.service';
import { CuentaNumeroGenerator } from './generators/cuenta-numero.generator';

describe('AccountsService', () => {
  let service: AccountsService;
  let generator: CuentaNumeroGenerator;

  const repositoryMock = {
    findOne: jest.fn(),
    find: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AccountsService,
        {
          provide: getRepositoryToken(Account),
          useValue: repositoryMock,
        },
        {
          provide: CuentaNumeroGenerator,
          useValue: { generar: jest.fn() },
        },
      ],
    }).compile();

    service = module.get(AccountsService);
    generator = module.get(CuentaNumeroGenerator);
  });

  describe('crearCuentaParaUsuario', () => {
    it('crea la cuenta con saldo 0 usando el manager recibido', async () => {
      (generator.generar as jest.Mock).mockReturnValue('3182947561');

      const save = jest.fn().mockImplementation((cuenta: Account) => cuenta);
      const create = jest.fn().mockImplementation((data) => data);
      const findOne = jest.fn().mockResolvedValue(null);

      const manager = {
        getRepository: jest.fn().mockReturnValue({ findOne, create, save }),
      } as unknown as EntityManager;

      const cuenta = await service.crearCuentaParaUsuario(manager, 7);

      expect(manager.getRepository).toHaveBeenCalledWith(Account);
      expect(findOne).toHaveBeenCalledWith({
        where: { numeroCuenta: '3182947561' },
      });
      expect(create).toHaveBeenCalledWith({
        user: { id: 7 },
        numeroCuenta: '3182947561',
        saldo: 0,
      });
      expect(save).toHaveBeenCalled();
      expect(cuenta).toEqual({
        user: { id: 7 },
        numeroCuenta: '3182947561',
        saldo: 0,
      });
    });

    it('reintenta cuando el número generado ya existe', async () => {
      (generator.generar as jest.Mock)
        .mockReturnValueOnce('1111111111')
        .mockReturnValueOnce('2222222222');

      const existente = { numeroCuenta: '1111111111' } as Account;
      const findOne = jest
        .fn()
        .mockResolvedValueOnce(existente)
        .mockResolvedValueOnce(null);
      const save = jest
        .fn()
        .mockImplementation((cuenta: Account) => cuenta);
      const create = jest.fn().mockImplementation((data) => data);

      const manager = {
        getRepository: jest.fn().mockReturnValue({ findOne, create, save }),
      } as unknown as EntityManager;

      const cuenta = await service.crearCuentaParaUsuario(manager, 8);

      expect(findOne).toHaveBeenCalledTimes(2);
      expect(save).toHaveBeenCalledTimes(1);
      expect(cuenta.numeroCuenta).toBe('2222222222');
    });

    it('lanza error si no logra un número único tras los reintentos', async () => {
      (generator.generar as jest.Mock).mockReturnValue('1111111111');

      const findOne = jest
        .fn()
        .mockResolvedValue({ numeroCuenta: '1111111111' } as Account);
      const save = jest.fn();
      const create = jest.fn();

      const manager = {
        getRepository: jest.fn().mockReturnValue({ findOne, create, save }),
      } as unknown as EntityManager;

      await expect(service.crearCuentaParaUsuario(manager, 9)).rejects.toThrow(
        'No se pudo generar un número de cuenta único',
      );
      expect(save).not.toHaveBeenCalled();
    });
  });

  describe('obtenerCuentaDelUsuario', () => {
    it('devuelve numero_cuenta y saldo del usuario', async () => {
      const cuenta = {
        id: 1,
        userId: 5,
        numeroCuenta: '3182947561',
        saldo: 0,
      };
      repositoryMock.findOne.mockResolvedValue(cuenta);

      await expect(service.obtenerCuentaDelUsuario(5)).resolves.toEqual({
        numeroCuenta: '3182947561',
        saldo: 0,
      });
      expect(repositoryMock.findOne).toHaveBeenCalledWith({
        where: { user: { id: 5 } },
      });
    });

    it('lanza 404 cuando el usuario no tiene cuenta', async () => {
      repositoryMock.findOne.mockResolvedValue(null);

      await expect(service.obtenerCuentaDelUsuario(5)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('listar', () => {
    it('lista cuentas ordenadas por id ascendente', async () => {
      const cuentas = [
        { id: 1, userId: 5, numeroCuenta: '3182947561', saldo: 0 },
      ];
      repositoryMock.find.mockResolvedValue(cuentas);

      await expect(service.listar()).resolves.toEqual([
        { id: 1, userId: 5, numeroCuenta: '3182947561', saldo: 0 },
      ]);
      expect(repositoryMock.find).toHaveBeenCalledWith({
        order: { id: 'ASC' },
      });
    });
  });
});
