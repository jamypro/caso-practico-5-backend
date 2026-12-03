import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { FakeDb } from '../../test/helpers/fake-db';
import { Account } from '../accounts/account.entity';
import { ReferenciaGenerator } from '../common/utils/referencia.generator';
import { Transaction } from './transaction.entity';
import { TransactionsService } from './transactions.service';

/**
 * Prueba de atomicidad (Fase 6): si algo falla DESPUÉS de restar el saldo,
 * el ROLLBACK debe dejar los saldos intactos y cero filas nuevas en
 * `transactions` (regla 1 de AGENTS.md).
 */
describe('TransactionsService (atomicidad)', () => {
  let service: TransactionsService;
  let db: FakeDb;

  beforeEach(async () => {
    db = new FakeDb();
    db.seedAccount({ id: 1, userId: 7, numeroCuenta: '1111111111', saldo: 1000 });
    db.seedUser({ id: 7, nombre: 'Luis', email: 'luis@example.com', rol: 'USUARIO' });

    const dataSource = {
      // Forzamos un fallo en el guardado de la transacción, es decir, DESPUÉS
      // de que el servicio ya haya restado el saldo y llamado accounts.save().
      createQueryRunner: jest.fn(() => {
        const runner = db.createQueryRunner();
        runner.transactionsRepo.save.mockRejectedValueOnce(
          new Error('fallo simulado de base de datos'),
        );
        return runner;
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TransactionsService,
        { provide: DataSource, useValue: dataSource },
        {
          provide: ReferenciaGenerator,
          useValue: { generar: jest.fn().mockReturnValue('PF-2026-000001') },
        },
        { provide: EventEmitter2, useValue: { emit: jest.fn() } },
        { provide: getRepositoryToken(Transaction), useValue: {} },
        { provide: getRepositoryToken(Account), useValue: {} },
      ],
    }).compile();

    service = module.get(TransactionsService);
  });

  it('revierte por completo si falla tras restar el saldo', async () => {
    await expect(service.retirar(7, { monto: 250 })).rejects.toThrow(
      'fallo simulado de base de datos',
    );

    // Saldo intacto: la resta en memoria nunca se aplicó.
    expect(db.accounts.get(1)!.saldo).toBe(1000);

    // Cero filas nuevas: la transacción no llegó a commitearse.
    expect(db.transactions.size).toBe(0);
  });
});
