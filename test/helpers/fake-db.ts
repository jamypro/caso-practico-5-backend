import { Account } from '../../src/accounts/account.entity';
import { Transaction } from '../../src/transactions/transaction.entity';
import { User } from '../../src/users/user.entity';

/**
 * Base de datos falsa en memoria para pruebas de transacciones.
 *
 * Emula el comportamiento que el `TransactionsService` (y el flujo e2e) esperan
 * de TypeORM + MySQL:
 *   - `createQueryRunner()` devuelve un runner con su propia vista "pendiente";
 *     los cambios solo se aplican al estado compartido al hacer COMMIT y se
 *     descartan con ROLLBACK (atomicidad).
 *   - Los `findOne` con `lock: { mode: 'pessimistic_write' }` adquieren un
 *     candado exclusivo por fila y bloquean a otras transacciones hasta que la
 *     que lo tiene haga COMMIT/ROLLBACK (concurrencia, `SELECT ... FOR UPDATE`).
 *   - `transaction(cb)` ejecuta el callback dentro de un runner y hace COMMIT o
 *     ROLLBACK automáticamente (lo usa `AuthService.register`).
 *
 * No usa `float`/`double`: los saldos se guardan como `number` con 2 decimales,
 * igual que el `DecimalTransformer` de las entidades reales.
 */

type Row = Record<string, any>;

/** Candado exclusivo por fila (mutex simple, no reentrante). */
class RowLocks {
  private readonly tails = new Map<number, Promise<void>>();
  private readonly holders = new Map<number, () => void>();

  /** Espera hasta que la fila esté libre y pasa a ser el titular del candado. */
  async acquire(id: number): Promise<void> {
    const previous = this.tails.get(id) ?? Promise.resolve();
    let release!: () => void;
    const tail = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.tails.set(id, tail);
    await previous;
    this.holders.set(id, release);
  }

  release(id: number): void {
    const release = this.holders.get(id);
    if (release) {
      this.holders.delete(id);
      release();
    }
  }
}

export class FakeDb {
  readonly accounts = new Map<number, Row>();
  readonly transactions = new Map<number, Row>();
  readonly users = new Map<number, Row>();

  private readonly locks = new RowLocks();

  private nextUserId = 1;
  private nextAccountId = 1;
  private nextTransactionId = 1;

  seedUser(user: Row & { id: number }): void {
    this.users.set(user.id, user);
    this.nextUserId = Math.max(this.nextUserId, user.id + 1);
  }

  seedAccount(account: Row & { id: number }): void {
    this.accounts.set(account.id, account);
    this.nextAccountId = Math.max(this.nextAccountId, account.id + 1);
  }

  allocateUserId(): number {
    return this.nextUserId++;
  }

  allocateAccountId(): number {
    return this.nextAccountId++;
  }

  allocateTransactionId(): number {
    return this.nextTransactionId++;
  }

  acquireAccountLock(id: number): Promise<void> {
    return this.locks.acquire(id);
  }

  releaseAccountLock(id: number): void {
    this.locks.release(id);
  }

  /** Busca una cuenta por id, por `user.id` o por `numeroCuenta` (sin candado). */
  findAccount(where: Row): Row | null {
    if (where?.id !== undefined) {
      return this.accounts.get(where.id) ?? null;
    }
    if (where?.user?.id !== undefined) {
      for (const account of this.accounts.values()) {
        if (account.userId === where.user.id || account.user?.id === where.user.id) {
          return account;
        }
      }
      return null;
    }
    if (where?.numeroCuenta !== undefined) {
      for (const account of this.accounts.values()) {
        if (account.numeroCuenta === where.numeroCuenta) {
          return account;
        }
      }
      return null;
    }
    return null;
  }

  findUser(where: Row): Row | null {
    if (where?.id !== undefined) {
      return this.users.get(where.id) ?? null;
    }
    if (where?.email !== undefined) {
      for (const user of this.users.values()) {
        if (user.email === where.email) {
          return user;
        }
      }
      return null;
    }
    return null;
  }

  findTransaction(where: Row): Row | null {
    if (where?.referencia !== undefined) {
      for (const tx of this.transactions.values()) {
        if (tx.referencia === where.referencia) {
          return tx;
        }
      }
      return null;
    }
    return null;
  }

  createQueryRunner(): FakeQueryRunner {
    return new FakeQueryRunner(this);
  }

  /** Ejecuta `callback` dentro de una transacción con COMMIT/ROLLBACK automático. */
  async transaction<T>(callback: (manager: FakeEntityManager) => Promise<T>): Promise<T> {
    const runner = this.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    try {
      const result = await callback(runner.manager);
      await runner.commitTransaction();
      return result;
    } catch (error) {
      await runner.rollbackTransaction();
      throw error;
    } finally {
      await runner.release();
    }
  }

  /** Repositorios inyectados (para servicios que usan `@InjectRepository`). */
  repositoryFor(entity: unknown): Row {
    if (entity === Account) {
      return {
        findOne: async ({ where }: { where: Row }) => {
          const found = this.findAccount(where);
          return found ? { ...found } : null;
        },
        find: async () => Array.from(this.accounts.values()).map((a) => ({ ...a })),
      };
    }
    if (entity === User) {
      return {
        findOne: async ({ where }: { where: Row }) => {
          const found = this.findUser(where);
          return found ? { ...found } : null;
        },
        find: async () => Array.from(this.users.values()).map((u) => ({ ...u })),
      };
    }
    if (entity === Transaction) {
      return {
        findOne: async ({ where }: { where: Row }) => {
          const found = this.findTransaction(where);
          return found ? { ...found } : null;
        },
        createQueryBuilder: () => this.historialQueryBuilder(),
      };
    }
    throw new Error(`Entidad inesperada en repositoryFor: ${String(entity)}`);
  }

  /** `dataSource` compatible con TypeORM: `transaction` y `createQueryRunner`. */
  asDataSource() {
    return {
      transaction: (callback: (manager: FakeQueryRunner['manager']) => Promise<unknown>) =>
        this.transaction(callback),
      createQueryRunner: () => this.createQueryRunner(),
    };
  }

  /** Query builder mínimo para `GET /transactions/historial` (paginado, fecha desc). */
  private historialQueryBuilder() {
    const qb = {
      whereClause: null as { cuentaId: number } | null,
      offset: 0,
      limit: 10,
      leftJoinAndSelect: () => qb,
      where: (_sql: string, params: { cuentaId: number }) => {
        qb.whereClause = params;
        return qb;
      },
      orderBy: () => qb,
      addOrderBy: () => qb,
      skip: (n: number) => {
        qb.offset = n;
        return qb;
      },
      take: (n: number) => {
        qb.limit = n;
        return qb;
      },
      getManyAndCount: async (): Promise<[Row[], number]> => {
        const cuentaId = qb.whereClause?.cuentaId;
        const rows = Array.from(this.transactions.values()).filter(
          (tx) => tx.cuentaOrigenId === cuentaId || tx.cuentaDestinoId === cuentaId,
        );
        rows.sort(
          (a, b) =>
            new Date(b.fecha).getTime() - new Date(a.fecha).getTime() ||
            (b.id as number) - (a.id as number),
        );
        const total = rows.length;
        const page = rows.slice(qb.offset, qb.offset + qb.limit);
        return [page.map((tx) => ({ ...tx })), total];
      },
    };
    return qb;
  }
}

export type FakeEntityManager = FakeQueryRunner['manager'];

export class FakeQueryRunner {
  readonly manager = { getRepository: (entity: unknown) => this.repoFor(entity) };

  readonly accountsRepo: { findOne: jest.Mock; create: jest.Mock; save: jest.Mock };
  readonly transactionsRepo: { findOne: jest.Mock; create: jest.Mock; save: jest.Mock };
  readonly usersRepo: { findOne: jest.Mock; create: jest.Mock; save: jest.Mock };

  connect = jest.fn(async () => undefined);
  startTransaction = jest.fn(async () => undefined);
  commitTransaction = jest.fn(async () => this.commit());
  rollbackTransaction = jest.fn(async () => this.rollback());
  release = jest.fn(async () => this.releaseLocks());

  private readonly pendingAccounts = new Map<number, Row>();
  private readonly pendingTransactions = new Map<number, Row>();
  private readonly pendingUsers = new Map<number, Row>();
  private readonly heldLocks = new Set<number>();

  constructor(private readonly db: FakeDb) {
    this.accountsRepo = {
      findOne: jest.fn(async (options: { where?: Row; lock?: unknown }) => {
        const where = options?.where ?? {};
        if (options?.lock) {
          const id = this.resolveAccountId(where);
          if (id === null) {
            return null;
          }
          await this.db.acquireAccountLock(id);
          this.heldLocks.add(id);
          const row = this.db.accounts.get(id);
          return row ? { ...row } : null;
        }
        const row = this.db.findAccount(where);
        return row ? { ...row } : null;
      }),
      create: jest.fn((data: Row) => ({ ...data })),
      save: jest.fn(async (data: Row | Row[]) => {
        const items = Array.isArray(data) ? data : [data];
        const saved = items.map((account) => this.persistAccount(account));
        return Array.isArray(data) ? saved : saved[0];
      }),
    };

    this.transactionsRepo = {
      findOne: jest.fn(async ({ where }: { where: Row }) => {
        const row = this.db.findTransaction(where);
        return row ? { ...row } : null;
      }),
      create: jest.fn((data: Row) => ({ ...data })),
      save: jest.fn(async (data: Row) => this.persistTransaction(data)),
    };

    this.usersRepo = {
      findOne: jest.fn(async ({ where }: { where: Row }) => {
        const row = this.db.findUser(where);
        return row ? { ...row } : null;
      }),
      create: jest.fn((data: Row) => ({ ...data })),
      save: jest.fn(async (data: Row) => {
        const user = { ...data };
        if (user.id === undefined) {
          user.id = this.db.allocateUserId();
        }
        this.pendingUsers.set(user.id, user);
        return user;
      }),
    };
  }

  private repoFor(entity: unknown) {
    if (entity === Account) {
      return this.accountsRepo;
    }
    if (entity === Transaction) {
      return this.transactionsRepo;
    }
    if (entity === User) {
      return this.usersRepo;
    }
    throw new Error(`Entidad inesperada en el manager: ${String(entity)}`);
  }

  private resolveAccountId(where: Row): number | null {
    if (where?.id !== undefined) {
      return where.id;
    }
    const row = this.db.findAccount(where);
    return row ? row.id : null;
  }

  private persistAccount(account: Row): Row {
    const row = { ...account };
    if (row.id === undefined) {
      row.id = this.db.allocateAccountId();
    }
    if (row.userId === undefined && row.user?.id !== undefined) {
      row.userId = row.user.id;
    }
    this.pendingAccounts.set(row.id, row);
    return row;
  }

  private persistTransaction(transaction: Row): Row {
    const row = { ...transaction };
    if (row.id === undefined) {
      row.id = this.db.allocateTransactionId();
    }
    if (row.fecha === undefined) {
      row.fecha = new Date();
    }
    row.cuentaOrigen = this.resolveAccountRef(row.cuentaOrigen);
    row.cuentaDestino = this.resolveAccountRef(row.cuentaDestino);
    row.cuentaOrigenId = row.cuentaOrigen ? row.cuentaOrigen.id : null;
    row.cuentaDestinoId = row.cuentaDestino ? row.cuentaDestino.id : null;
    row.ejecutadoPorId = row.ejecutadoPor?.id ?? null;
    this.pendingTransactions.set(row.id, row);
    return row;
  }

  private resolveAccountRef(ref: Row | null): Row | null {
    if (!ref) {
      return null;
    }
    const id = typeof ref === 'object' ? ref.id : ref;
    const pending = this.pendingAccounts.get(id);
    if (pending) {
      return { ...pending };
    }
    const committed = this.db.accounts.get(id);
    return committed ? { ...committed } : ref;
  }

  private commit(): void {
    for (const [id, row] of this.pendingAccounts) {
      this.db.accounts.set(id, row);
    }
    for (const [id, row] of this.pendingTransactions) {
      this.db.transactions.set(id, row);
    }
    for (const [id, row] of this.pendingUsers) {
      this.db.users.set(id, row);
    }
    this.pendingAccounts.clear();
    this.pendingTransactions.clear();
    this.pendingUsers.clear();
    this.releaseLocks();
  }

  private rollback(): void {
    this.pendingAccounts.clear();
    this.pendingTransactions.clear();
    this.pendingUsers.clear();
    this.releaseLocks();
  }

  private releaseLocks(): void {
    for (const id of this.heldLocks) {
      this.db.releaseAccountLock(id);
    }
    this.heldLocks.clear();
  }
}
