import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Account } from '../accounts/account.entity';
import { Rol } from '../common/enums/rol.enum';
import { TipoTransaccion } from '../common/enums/tipo-transaccion.enum';
import { TRANSACCION_COMPLETADA } from '../common/events/eventos';
import { ReferenciaGenerator } from '../common/utils/referencia.generator';
import { User } from '../users/user.entity';
import { Transaction } from './transaction.entity';
import { TransactionsService } from './transactions.service';

describe('TransactionsService', () => {
  let service: TransactionsService;

  let accountRepo: {
    findOne: jest.Mock;
    save: jest.Mock;
  };
  let transactionRepo: {
    findOne: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
  };
  let userRepo: { findOne: jest.Mock };
  let accountsRepositoryMock: { findOne: jest.Mock };
  let transactionsRepositoryMock: {
    findOne: jest.Mock;
    createQueryBuilder: jest.Mock;
  };
  let queryRunner: {
    connect: jest.Mock;
    startTransaction: jest.Mock;
    commitTransaction: jest.Mock;
    rollbackTransaction: jest.Mock;
    release: jest.Mock;
    manager: { getRepository: jest.Mock };
  };
  let eventEmitter: { emit: jest.Mock };

  const FECHA = new Date('2026-12-02T10:00:00.000Z');

  beforeEach(async () => {
    accountRepo = { findOne: jest.fn(), save: jest.fn() };
    transactionRepo = { findOne: jest.fn(), create: jest.fn(), save: jest.fn() };
    userRepo = { findOne: jest.fn() };

    accountsRepositoryMock = { findOne: jest.fn() };
    transactionsRepositoryMock = {
      findOne: jest.fn(),
      createQueryBuilder: jest.fn(),
    };

    queryRunner = {
      connect: jest.fn().mockResolvedValue(undefined),
      startTransaction: jest.fn().mockResolvedValue(undefined),
      commitTransaction: jest.fn().mockResolvedValue(undefined),
      rollbackTransaction: jest.fn().mockResolvedValue(undefined),
      release: jest.fn().mockResolvedValue(undefined),
      manager: { getRepository: jest.fn() },
    };

    queryRunner.manager.getRepository.mockImplementation((entity: unknown) => {
      if (entity === Account) return accountRepo;
      if (entity === Transaction) return transactionRepo;
      if (entity === User) return userRepo;
      throw new Error(`Entidad inesperada: ${String(entity)}`);
    });

    eventEmitter = { emit: jest.fn() };

    transactionRepo.create.mockImplementation((data: unknown) => data);
    transactionRepo.save.mockImplementation(async (data: unknown) => ({
      ...(data as object),
      id: 1,
      fecha: FECHA,
    }));
    transactionRepo.findOne.mockResolvedValue(null);

    const dataSourceMock = {
      createQueryRunner: jest.fn().mockReturnValue(queryRunner),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TransactionsService,
        { provide: DataSource, useValue: dataSourceMock },
        {
          provide: ReferenciaGenerator,
          useValue: { generar: jest.fn().mockReturnValue('PF-2026-000001') },
        },
        { provide: EventEmitter2, useValue: eventEmitter },
        {
          provide: getRepositoryToken(Transaction),
          useValue: transactionsRepositoryMock,
        },
        {
          provide: getRepositoryToken(Account),
          useValue: accountsRepositoryMock,
        },
      ],
    }).compile();

    service = module.get(TransactionsService);
  });

  describe('depositar', () => {
    it('suma al saldo destino, guarda la transacción y emite el evento tras el commit', async () => {
      accountRepo.findOne.mockResolvedValue({
        id: 2,
        userId: 9,
        numeroCuenta: '2222222222',
        saldo: 1000,
      });
      accountRepo.save.mockImplementation(async (cuenta: Account) => cuenta);
      userRepo.findOne.mockResolvedValue({
        id: 9,
        nombre: 'Ana',
        email: 'ana@example.com',
      });

      const resultado = await service.depositar(1, {
        numeroCuenta: '2222222222',
        monto: 500,
      });

      expect(resultado).toEqual({
        tipo: TipoTransaccion.DEPOSITO,
        monto: 500,
        referencia: 'PF-2026-000001',
        nuevoSaldo: 1500,
        fecha: FECHA,
      });

      expect(queryRunner.commitTransaction).toHaveBeenCalled();
      expect(queryRunner.rollbackTransaction).not.toHaveBeenCalled();
      expect(queryRunner.release).toHaveBeenCalled();

      expect(transactionRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          tipo: TipoTransaccion.DEPOSITO,
          cuentaOrigen: null,
          saldoOrigenResultante: null,
          ejecutadoPor: { id: 1 },
        }),
      );

      expect(eventEmitter.emit).toHaveBeenCalledWith(
        TRANSACCION_COMPLETADA,
        expect.objectContaining({
          tipo: TipoTransaccion.DEPOSITO,
          monto: '500.00',
          ejecutadoPor: 1,
          origen: null,
          destino: expect.objectContaining({
            userId: 9,
            cuentaId: 2,
            saldoResultante: '1500.00',
          }),
        }),
      );
    });

    it('lanza 404 si la cuenta destino no existe y no inserta nada', async () => {
      accountRepo.findOne.mockResolvedValue(null);

      await expect(
        service.depositar(1, { numeroCuenta: '9999999999', monto: 500 }),
      ).rejects.toThrow(NotFoundException);

      expect(transactionRepo.save).not.toHaveBeenCalled();
      expect(eventEmitter.emit).not.toHaveBeenCalled();
      expect(queryRunner.rollbackTransaction).toHaveBeenCalled();
    });

    it('lanza 400 si el monto tiene más de 2 decimales', async () => {
      await expect(
        service.depositar(1, { numeroCuenta: '2222222222', monto: 10.999 }),
      ).rejects.toThrow(BadRequestException);

      expect(accountRepo.findOne).not.toHaveBeenCalled();
    });

    it('lanza 400 si el monto es cero', async () => {
      await expect(
        service.depositar(1, { numeroCuenta: '2222222222', monto: 0 }),
      ).rejects.toThrow(BadRequestException);

      expect(accountRepo.findOne).not.toHaveBeenCalled();
      expect(transactionRepo.save).not.toHaveBeenCalled();
    });

    it('lanza 400 si el monto es negativo', async () => {
      await expect(
        service.depositar(1, { numeroCuenta: '2222222222', monto: -100 }),
      ).rejects.toThrow(BadRequestException);

      expect(accountRepo.findOne).not.toHaveBeenCalled();
      expect(transactionRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('retirar', () => {
    it('lanza 400 por saldo insuficiente sin insertar transacción ni emitir evento', async () => {
      accountRepo.findOne.mockResolvedValue({
        id: 1,
        userId: 7,
        numeroCuenta: '1111111111',
        saldo: 100,
      });

      await expect(service.retirar(7, { monto: 500 })).rejects.toThrow(
        BadRequestException,
      );

      expect(transactionRepo.save).not.toHaveBeenCalled();
      expect(eventEmitter.emit).not.toHaveBeenCalled();
      expect(queryRunner.rollbackTransaction).toHaveBeenCalled();
    });

    it('resta del saldo propio y devuelve el nuevo saldo', async () => {
      accountRepo.findOne.mockResolvedValue({
        id: 1,
        userId: 7,
        numeroCuenta: '1111111111',
        saldo: 1000,
      });
      accountRepo.save.mockImplementation(async (cuenta: Account) => cuenta);
      userRepo.findOne.mockResolvedValue({
        id: 7,
        nombre: 'Luis',
        email: 'luis@example.com',
      });

      const resultado = await service.retirar(7, { monto: 250.5 });

      expect(resultado.nuevoSaldo).toBe(749.5);
      expect(transactionRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          tipo: TipoTransaccion.RETIRO,
          cuentaDestino: null,
          saldoDestinoResultante: null,
        }),
      );
      expect(eventEmitter.emit).toHaveBeenCalledWith(
        TRANSACCION_COMPLETADA,
        expect.objectContaining({
          tipo: TipoTransaccion.RETIRO,
          monto: '250.50',
          origen: expect.objectContaining({ saldoResultante: '749.50' }),
          destino: null,
        }),
      );
    });
  });

  describe('transferir', () => {
    it('bloquea ambas cuentas en orden de id ascendente y transfiere', async () => {
      // Descubrimiento sin bloqueo: origen id 5, destino id 2.
      accountRepo.findOne
        .mockResolvedValueOnce({
          id: 5,
          userId: 7,
          numeroCuenta: '1111111111',
          saldo: 2000,
        })
        .mockResolvedValueOnce({
          id: 2,
          userId: 9,
          numeroCuenta: '2222222222',
          saldo: 1000,
        })
        // Bloqueos (en orden ascendente: 2 y luego 5).
        .mockResolvedValueOnce({
          id: 2,
          userId: 9,
          numeroCuenta: '2222222222',
          saldo: 1000,
        })
        .mockResolvedValueOnce({
          id: 5,
          userId: 7,
          numeroCuenta: '1111111111',
          saldo: 2000,
        });

      accountRepo.save.mockImplementation(async (cuentas: Account[]) => cuentas);
      userRepo.findOne.mockImplementation(async ({ where }) => ({
        id: where.id,
        nombre: where.id === 7 ? 'Luis' : 'Ana',
        email: where.id === 7 ? 'luis@example.com' : 'ana@example.com',
      }));

      const resultado = await service.transferir(7, {
        numeroCuentaDestino: '2222222222',
        monto: 500,
      });

      expect(resultado.nuevoSaldo).toBe(1500);

      const bloqueos = accountRepo.findOne.mock.calls.filter(
        (call) => call[0]?.lock,
      );
      expect(bloqueos.map((call) => call[0].where.id)).toEqual([2, 5]);

      expect(eventEmitter.emit).toHaveBeenCalledWith(
        TRANSACCION_COMPLETADA,
        expect.objectContaining({
          tipo: TipoTransaccion.TRANSFERENCIA,
          origen: expect.objectContaining({
            userId: 7,
            saldoResultante: '1500.00',
          }),
          destino: expect.objectContaining({
            userId: 9,
            saldoResultante: '1500.00',
          }),
        }),
      );
    });

    it('lanza 400 al transferir a la propia cuenta', async () => {
      accountRepo.findOne
        .mockResolvedValueOnce({
          id: 1,
          userId: 7,
          numeroCuenta: '1111111111',
          saldo: 2000,
        })
        .mockResolvedValueOnce({
          id: 1,
          userId: 7,
          numeroCuenta: '1111111111',
          saldo: 2000,
        });

      await expect(
        service.transferir(7, {
          numeroCuentaDestino: '1111111111',
          monto: 500,
        }),
      ).rejects.toThrow(BadRequestException);

      expect(transactionRepo.save).not.toHaveBeenCalled();
      expect(eventEmitter.emit).not.toHaveBeenCalled();
    });

    it('lanza 404 si la cuenta destino no existe', async () => {
      accountRepo.findOne
        .mockResolvedValueOnce({
          id: 1,
          userId: 7,
          numeroCuenta: '1111111111',
          saldo: 2000,
        })
        .mockResolvedValueOnce(null);

      await expect(
        service.transferir(7, {
          numeroCuentaDestino: '9999999999',
          monto: 500,
        }),
      ).rejects.toThrow(NotFoundException);

      expect(transactionRepo.save).not.toHaveBeenCalled();
    });

    it('lanza 400 por saldo insuficiente tras bloquear', async () => {
      accountRepo.findOne
        .mockResolvedValueOnce({
          id: 1,
          userId: 7,
          numeroCuenta: '1111111111',
          saldo: 100,
        })
        .mockResolvedValueOnce({
          id: 2,
          userId: 9,
          numeroCuenta: '2222222222',
          saldo: 1000,
        })
        .mockResolvedValueOnce({
          id: 1,
          userId: 7,
          numeroCuenta: '1111111111',
          saldo: 100,
        })
        .mockResolvedValueOnce({
          id: 2,
          userId: 9,
          numeroCuenta: '2222222222',
          saldo: 1000,
        });

      await expect(
        service.transferir(7, {
          numeroCuentaDestino: '2222222222',
          monto: 500,
        }),
      ).rejects.toThrow(BadRequestException);

      expect(transactionRepo.save).not.toHaveBeenCalled();
      expect(eventEmitter.emit).not.toHaveBeenCalled();
    });
  });

  describe('historial', () => {
    it('devuelve solo los movimientos donde la cuenta del usuario participa, paginados', async () => {
      accountsRepositoryMock.findOne.mockResolvedValue({
        id: 5,
        userId: 7,
        numeroCuenta: '1111111111',
      });

      const transaccion = {
        referencia: 'PF-2026-000001',
        tipo: TipoTransaccion.TRANSFERENCIA,
        monto: 500,
        fecha: FECHA,
        cuentaOrigen: { numeroCuenta: '1111111111' },
        cuentaDestino: { numeroCuenta: '2222222222' },
        saldoOrigenResultante: 1500,
        saldoDestinoResultante: 1500,
      };

      const qb = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn().mockResolvedValue([[transaccion], 1]),
      };
      transactionsRepositoryMock.createQueryBuilder.mockReturnValue(qb);

      const resultado = await service.historial(7, 1, 10);

      expect(resultado).toEqual({
        data: [
          expect.objectContaining({
            referencia: 'PF-2026-000001',
            numeroCuentaOrigen: '1111111111',
            numeroCuentaDestino: '2222222222',
          }),
        ],
        total: 1,
        page: 1,
        limit: 10,
      });

      expect(qb.where).toHaveBeenCalledWith(
        't.cuenta_origen_id = :cuentaId OR t.cuenta_destino_id = :cuentaId',
        { cuentaId: 5 },
      );
      expect(qb.orderBy).toHaveBeenCalledWith('t.fecha', 'DESC');
      expect(qb.skip).toHaveBeenCalledWith(0);
      expect(qb.take).toHaveBeenCalledWith(10);
    });

    it('lanza 404 si el usuario no tiene cuenta', async () => {
      accountsRepositoryMock.findOne.mockResolvedValue(null);

      await expect(service.historial(7, 1, 10)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('obtenerComprobante', () => {
    const transaccion = {
      referencia: 'PF-2026-000001',
      tipo: TipoTransaccion.TRANSFERENCIA,
      monto: 500,
      fecha: FECHA,
      cuentaOrigenId: 5,
      cuentaDestinoId: 2,
      cuentaOrigen: { numeroCuenta: '1111111111' },
      cuentaDestino: { numeroCuenta: '2222222222' },
      saldoOrigenResultante: 1500,
      saldoDestinoResultante: 1500,
    };

    it('devuelve el comprobante si el usuario participa como origen', async () => {
      transactionsRepositoryMock.findOne.mockResolvedValue(transaccion);
      accountsRepositoryMock.findOne.mockResolvedValue({ id: 5, userId: 7 });

      const resultado = await service.obtenerComprobante(
        7,
        Rol.USUARIO,
        'PF-2026-000001',
      );

      expect(resultado.referencia).toBe('PF-2026-000001');
      expect(resultado.numeroCuentaOrigen).toBe('1111111111');
    });

    it('lanza 403 si el usuario no participa y no es ADMIN', async () => {
      transactionsRepositoryMock.findOne.mockResolvedValue(transaccion);
      accountsRepositoryMock.findOne.mockResolvedValue({ id: 99, userId: 7 });

      await expect(
        service.obtenerComprobante(7, Rol.USUARIO, 'PF-2026-000001'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('permite el acceso a un ADMIN aunque no participe', async () => {
      transactionsRepositoryMock.findOne.mockResolvedValue(transaccion);

      const resultado = await service.obtenerComprobante(
        1,
        Rol.ADMIN,
        'PF-2026-000001',
      );

      expect(resultado.referencia).toBe('PF-2026-000001');
      expect(accountsRepositoryMock.findOne).not.toHaveBeenCalled();
    });

    it('lanza 404 si la referencia no existe', async () => {
      transactionsRepositoryMock.findOne.mockResolvedValue(null);

      await expect(
        service.obtenerComprobante(7, Rol.USUARIO, 'PF-2026-999999'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  it('no deja que un error del listener afecte la respuesta', async () => {
    accountRepo.findOne.mockResolvedValue({
      id: 2,
      userId: 9,
      numeroCuenta: '2222222222',
      saldo: 1000,
    });
    accountRepo.save.mockImplementation(async (cuenta: Account) => cuenta);
    userRepo.findOne.mockResolvedValue({
      id: 9,
      nombre: 'Ana',
      email: 'ana@example.com',
    });
    eventEmitter.emit.mockImplementation(() => {
      throw new Error('listener roto');
    });

    await expect(
      service.depositar(1, { numeroCuenta: '2222222222', monto: 500 }),
    ).resolves.toEqual(
      expect.objectContaining({ nuevoSaldo: 1500, referencia: 'PF-2026-000001' }),
    );
  });
});
