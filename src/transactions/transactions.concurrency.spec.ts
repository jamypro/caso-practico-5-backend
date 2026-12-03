import { BadRequestException } from '@nestjs/common';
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
 * Prueba de concurrencia (Fase 6): dos transferencias simultáneas desde la
 * misma cuenta cuyo saldo solo alcanza para una. Gracias al candado pesimista
 * (`SELECT ... FOR UPDATE`) y al orden de bloqueo por id ascendente, una queda
 * serializada tras la otra, el saldo nunca es negativo y solo una tiene éxito.
 */
describe('TransactionsService (concurrencia)', () => {
  let service: TransactionsService;
  let db: FakeDb;

  beforeEach(async () => {
    db = new FakeDb();

    // Origen A (id 1): saldo 100, solo alcanza para UNA transferencia de 100.
    db.seedAccount({ id: 1, userId: 7, numeroCuenta: '1111111111', saldo: 100 });
    // Destino B (id 2): saldo 0.
    db.seedAccount({ id: 2, userId: 9, numeroCuenta: '2222222222', saldo: 0 });
    db.seedUser({ id: 7, nombre: 'Luis', email: 'luis@example.com', rol: 'USUARIO' });
    db.seedUser({ id: 9, nombre: 'Ana', email: 'ana@example.com', rol: 'USUARIO' });

    const dataSource = {
      createQueryRunner: jest.fn(() => db.createQueryRunner()),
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

  it('deja pasar una sola transferencia y el saldo final nunca es negativo', async () => {
    const resultado = await Promise.all([
      service
        .transferir(7, { numeroCuentaDestino: '2222222222', monto: 100 })
        .then(() => 'ok')
        .catch((error: unknown) => error),
      service
        .transferir(7, { numeroCuentaDestino: '2222222222', monto: 100 })
        .then(() => 'ok')
        .catch((error: unknown) => error),
    ]);

    const exitos = resultado.filter((r) => r === 'ok');
    const fallos = resultado.filter((r) => r instanceof Error);

    // Solo una transferencia tiene éxito; la otra se rechaza por fondos insuficientes.
    expect(exitos).toHaveLength(1);
    expect(fallos).toHaveLength(1);
    expect(fallos[0]).toBeInstanceOf(BadRequestException);

    const origen = db.accounts.get(1)!;
    const destino = db.accounts.get(2)!;

    // El saldo final nunca es negativo: origen queda en 0 y destino recibe 100.
    expect(origen.saldo).toBe(0);
    expect(destino.saldo).toBe(100);
    expect(origen.saldo).toBeGreaterThanOrEqual(0);
    expect(destino.saldo).toBeGreaterThanOrEqual(0);

    // Solo se insertó UNA fila de transacción (la que hizo COMMIT).
    expect(db.transactions.size).toBe(1);
  });
});
