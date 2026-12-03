import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { Account } from '../accounts/account.entity';
import { Rol } from '../common/enums/rol.enum';
import { TipoTransaccion } from '../common/enums/tipo-transaccion.enum';
import {
  ParticipanteTransaccion,
  TRANSACCION_COMPLETADA,
  TransaccionCompletadaEvent,
} from '../common/events/eventos';
import { ReferenciaGenerator } from '../common/utils/referencia.generator';
import { generarReferenciaUnica } from '../common/utils/referencia-unica';
import { User } from '../users/user.entity';
import { DepositoDto } from './dto/deposito.dto';
import { HistorialResponseDto } from './dto/historial-response.dto';
import { RetiroDto } from './dto/retiro.dto';
import { TransaccionDetalleDto } from './dto/transaccion-detalle.dto';
import { TransaccionResponseDto } from './dto/transaccion-response.dto';
import { TransferenciaDto } from './dto/transferencia.dto';
import { Transaction } from './transaction.entity';

@Injectable()
export class TransactionsService {
  private readonly logger = new Logger(TransactionsService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly referenciaGenerator: ReferenciaGenerator,
    private readonly eventEmitter: EventEmitter2,
    @InjectRepository(Transaction)
    private readonly transactionsRepository: Repository<Transaction>,
    @InjectRepository(Account)
    private readonly accountsRepository: Repository<Account>,
  ) {}

  /** Depósito (ADMIN): suma al saldo de la cuenta destino. */
  async depositar(
    adminId: number,
    dto: DepositoDto,
  ): Promise<TransaccionResponseDto> {
    const centavos = this.montoACentavos(dto.monto);

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    let evento: TransaccionCompletadaEvent;
    let respuesta: TransaccionResponseDto;

    try {
      const accounts = queryRunner.manager.getRepository(Account);
      const transactions = queryRunner.manager.getRepository(Transaction);
      const users = queryRunner.manager.getRepository(User);

      const cuentaDestino = await accounts.findOne({
        where: { numeroCuenta: dto.numeroCuenta },
        lock: { mode: 'pessimistic_write' },
      });

      if (!cuentaDestino) {
        throw new NotFoundException('Cuenta destino no encontrada');
      }

      const nuevoDestino = this.aCentavos(cuentaDestino.saldo) + centavos;
      cuentaDestino.saldo = nuevoDestino / 100;
      await accounts.save(cuentaDestino);

      const referencia = await this.generarReferenciaUnicaEnManager(
        queryRunner.manager,
      );

      const transaccion = transactions.create({
        referencia,
        tipo: TipoTransaccion.DEPOSITO,
        monto: centavos / 100,
        cuentaOrigen: null,
        cuentaDestino: { id: cuentaDestino.id },
        saldoOrigenResultante: null,
        saldoDestinoResultante: nuevoDestino / 100,
        ejecutadoPor: { id: adminId },
      });
      const guardada = await transactions.save(transaccion);

      const titular = await users.findOne({ where: { id: cuentaDestino.userId } });
      if (!titular) {
        throw new NotFoundException('Titular de la cuenta no encontrado');
      }

      await queryRunner.commitTransaction();

      const fecha = guardada.fecha ?? new Date();
      evento = {
        referencia,
        tipo: TipoTransaccion.DEPOSITO,
        monto: this.formatearCentavos(centavos),
        fecha,
        ejecutadoPor: adminId,
        origen: null,
        destino: this.participante(cuentaDestino, titular, nuevoDestino),
      };

      respuesta = {
        tipo: TipoTransaccion.DEPOSITO,
        monto: centavos / 100,
        referencia,
        nuevoSaldo: nuevoDestino / 100,
        fecha,
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }

    this.emitirTransaccionCompletada(evento);
    return respuesta;
  }

  /** Retiro (USUARIO): resta del saldo de la cuenta propia. */
  async retirar(
    userId: number,
    dto: RetiroDto,
  ): Promise<TransaccionResponseDto> {
    const centavos = this.montoACentavos(dto.monto);

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    let evento: TransaccionCompletadaEvent;
    let respuesta: TransaccionResponseDto;

    try {
      const accounts = queryRunner.manager.getRepository(Account);
      const transactions = queryRunner.manager.getRepository(Transaction);
      const users = queryRunner.manager.getRepository(User);

      const cuentaOrigen = await accounts.findOne({
        where: { user: { id: userId } },
        lock: { mode: 'pessimistic_write' },
      });

      if (!cuentaOrigen) {
        throw new NotFoundException('No existe una cuenta para este usuario');
      }

      const saldoOrigen = this.aCentavos(cuentaOrigen.saldo);
      if (saldoOrigen < centavos) {
        throw new BadRequestException('Saldo insuficiente');
      }

      const nuevoOrigen = saldoOrigen - centavos;
      cuentaOrigen.saldo = nuevoOrigen / 100;
      await accounts.save(cuentaOrigen);

      const referencia = await this.generarReferenciaUnicaEnManager(
        queryRunner.manager,
      );

      const transaccion = transactions.create({
        referencia,
        tipo: TipoTransaccion.RETIRO,
        monto: centavos / 100,
        cuentaOrigen: { id: cuentaOrigen.id },
        cuentaDestino: null,
        saldoOrigenResultante: nuevoOrigen / 100,
        saldoDestinoResultante: null,
        ejecutadoPor: { id: userId },
      });
      const guardada = await transactions.save(transaccion);

      const titular = await users.findOne({ where: { id: cuentaOrigen.userId } });
      if (!titular) {
        throw new NotFoundException('Titular de la cuenta no encontrado');
      }

      await queryRunner.commitTransaction();

      const fecha = guardada.fecha ?? new Date();
      evento = {
        referencia,
        tipo: TipoTransaccion.RETIRO,
        monto: this.formatearCentavos(centavos),
        fecha,
        ejecutadoPor: userId,
        origen: this.participante(cuentaOrigen, titular, nuevoOrigen),
        destino: null,
      };

      respuesta = {
        tipo: TipoTransaccion.RETIRO,
        monto: centavos / 100,
        referencia,
        nuevoSaldo: nuevoOrigen / 100,
        fecha,
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }

    this.emitirTransaccionCompletada(evento);
    return respuesta;
  }

  /** Transferencia (autenticado): resta al origen y suma al destino. */
  async transferir(
    userId: number,
    dto: TransferenciaDto,
  ): Promise<TransaccionResponseDto> {
    const centavos = this.montoACentavos(dto.monto);

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    let evento: TransaccionCompletadaEvent;
    let respuesta: TransaccionResponseDto;

    try {
      const accounts = queryRunner.manager.getRepository(Account);
      const transactions = queryRunner.manager.getRepository(Transaction);
      const users = queryRunner.manager.getRepository(User);

      // 1) Descubrir ids y validar existencia / auto-transferencia (sin bloqueo).
      const origenDescubierta = await accounts.findOne({
        where: { user: { id: userId } },
      });
      if (!origenDescubierta) {
        throw new NotFoundException('No existe una cuenta para este usuario');
      }

      const destinoDescubierta = await accounts.findOne({
        where: { numeroCuenta: dto.numeroCuentaDestino },
      });
      if (!destinoDescubierta) {
        throw new NotFoundException('Cuenta destino no encontrada');
      }

      if (origenDescubierta.id === destinoDescubierta.id) {
        throw new BadRequestException(
          'No puedes transferir a tu propia cuenta',
        );
      }

      // 2) Bloquear SIEMPRE ambas cuentas en orden de id ascendente (evita deadlocks).
      const bloqueadas = await this.bloquearCuentasEnOrden(accounts, [
        origenDescubierta.id,
        destinoDescubierta.id,
      ]);
      const cuentaOrigen = bloqueadas.get(origenDescubierta.id)!;
      const cuentaDestino = bloqueadas.get(destinoDescubierta.id)!;

      // 3) Validar saldo suficiente (400) antes de modificar saldos.
      const saldoOrigen = this.aCentavos(cuentaOrigen.saldo);
      if (saldoOrigen < centavos) {
        throw new BadRequestException('Saldo insuficiente');
      }

      const nuevoOrigen = saldoOrigen - centavos;
      const nuevoDestino = this.aCentavos(cuentaDestino.saldo) + centavos;

      cuentaOrigen.saldo = nuevoOrigen / 100;
      cuentaDestino.saldo = nuevoDestino / 100;
      await accounts.save([cuentaOrigen, cuentaDestino]);

      const referencia = await this.generarReferenciaUnicaEnManager(
        queryRunner.manager,
      );

      const transaccion = transactions.create({
        referencia,
        tipo: TipoTransaccion.TRANSFERENCIA,
        monto: centavos / 100,
        cuentaOrigen: { id: cuentaOrigen.id },
        cuentaDestino: { id: cuentaDestino.id },
        saldoOrigenResultante: nuevoOrigen / 100,
        saldoDestinoResultante: nuevoDestino / 100,
        ejecutadoPor: { id: userId },
      });
      const guardada = await transactions.save(transaccion);

      const [titularOrigen, titularDestino] = await Promise.all([
        users.findOne({ where: { id: cuentaOrigen.userId } }),
        users.findOne({ where: { id: cuentaDestino.userId } }),
      ]);
      if (!titularOrigen || !titularDestino) {
        throw new NotFoundException('Titular de la cuenta no encontrado');
      }

      await queryRunner.commitTransaction();

      const fecha = guardada.fecha ?? new Date();
      evento = {
        referencia,
        tipo: TipoTransaccion.TRANSFERENCIA,
        monto: this.formatearCentavos(centavos),
        fecha,
        ejecutadoPor: userId,
        origen: this.participante(cuentaOrigen, titularOrigen, nuevoOrigen),
        destino: this.participante(cuentaDestino, titularDestino, nuevoDestino),
      };

      respuesta = {
        tipo: TipoTransaccion.TRANSFERENCIA,
        monto: centavos / 100,
        referencia,
        nuevoSaldo: nuevoOrigen / 100,
        fecha,
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }

    this.emitirTransaccionCompletada(evento);
    return respuesta;
  }

  /** Historial paginado: solo movimientos donde la cuenta del usuario es origen o destino. */
  async historial(
    userId: number,
    page: number,
    limit: number,
  ): Promise<HistorialResponseDto> {
    const cuenta = await this.accountsRepository.findOne({
      where: { user: { id: userId } },
    });

    if (!cuenta) {
      throw new NotFoundException('No existe una cuenta para este usuario');
    }

    const [transacciones, total] = await this.transactionsRepository
      .createQueryBuilder('t')
      .leftJoinAndSelect('t.cuentaOrigen', 'cuentaOrigen')
      .leftJoinAndSelect('t.cuentaDestino', 'cuentaDestino')
      .where(
        't.cuenta_origen_id = :cuentaId OR t.cuenta_destino_id = :cuentaId',
        { cuentaId: cuenta.id },
      )
      .orderBy('t.fecha', 'DESC')
      .addOrderBy('t.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      data: transacciones.map((transaccion) => this.toDetalle(transaccion)),
      total,
      page,
      limit,
    };
  }

  /** Comprobante por referencia: solo si el usuario participa o es ADMIN. */
  async obtenerComprobante(
    userId: number,
    rol: Rol,
    referencia: string,
  ): Promise<TransaccionDetalleDto> {
    const transaccion = await this.transactionsRepository.findOne({
      where: { referencia },
      relations: { cuentaOrigen: true, cuentaDestino: true },
    });

    if (!transaccion) {
      throw new NotFoundException('Comprobante no encontrado');
    }

    if (rol !== Rol.ADMIN) {
      const cuenta = await this.accountsRepository.findOne({
        where: { user: { id: userId } },
      });

      const participa =
        cuenta !== null &&
        (transaccion.cuentaOrigenId === cuenta.id ||
          transaccion.cuentaDestinoId === cuenta.id);

      if (!participa) {
        throw new ForbiddenException('No tienes acceso a este comprobante');
      }
    }

    return this.toDetalle(transaccion);
  }

  /** Bloquea cuentas por id en orden ascendente, evitando deadlocks cruzados. */
  private async bloquearCuentasEnOrden(
    accounts: Repository<Account>,
    ids: number[],
  ): Promise<Map<number, Account>> {
    const resultado = new Map<number, Account>();

    for (const id of [...ids].sort((a, b) => a - b)) {
      const cuenta = await accounts.findOne({
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });

      if (!cuenta) {
        throw new NotFoundException('Cuenta no encontrada');
      }

      resultado.set(id, cuenta);
    }

    return resultado;
  }

  /** Genera una referencia única consultando el repositorio dentro de la transacción. */
  private async generarReferenciaUnicaEnManager(
    manager: EntityManager,
  ): Promise<string> {
    const transactions = manager.getRepository(Transaction);

    return generarReferenciaUnica(
      this.referenciaGenerator,
      async (referencia) => {
        const existente = await transactions.findOne({ where: { referencia } });
        return existente !== null;
      },
    );
  }

  /**
   * Valida el monto (mayor que 0 y máximo 2 decimales) y lo convierte a
   * centavos enteros para operar sin `float` (regla 4 de AGENTS.md).
   */
  private montoACentavos(monto: number): number {
    if (!Number.isFinite(monto)) {
      throw new BadRequestException('El monto debe ser un número válido');
    }
    if (monto <= 0) {
      throw new BadRequestException('El monto debe ser mayor que 0');
    }

    const centavos = Math.round(monto * 100);
    if (Math.abs(monto * 100 - centavos) > 1e-6) {
      throw new BadRequestException('El monto debe tener máximo 2 decimales');
    }

    return centavos;
  }

  /** Convierte un saldo DECIMAL(15,2) (number) a centavos enteros. */
  private aCentavos(valor: number): number {
    return Math.round(valor * 100);
  }

  /** Formatea centavos enteros como string con 2 decimales exactos. */
  private formatearCentavos(centavos: number): string {
    const signo = centavos < 0 ? '-' : '';
    const absoluto = Math.abs(centavos);
    const enteros = Math.floor(absoluto / 100);
    const decimales = (absoluto % 100).toString().padStart(2, '0');
    return `${signo}${enteros}.${decimales}`;
  }

  private toDetalle(transaccion: Transaction): TransaccionDetalleDto {
    return {
      referencia: transaccion.referencia,
      tipo: transaccion.tipo,
      monto: transaccion.monto,
      fecha: transaccion.fecha,
      numeroCuentaOrigen: transaccion.cuentaOrigen?.numeroCuenta ?? null,
      numeroCuentaDestino: transaccion.cuentaDestino?.numeroCuenta ?? null,
      saldoOrigenResultante: transaccion.saldoOrigenResultante,
      saldoDestinoResultante: transaccion.saldoDestinoResultante,
    };
  }

  private participante(
    cuenta: Account,
    titular: User,
    saldoResultanteCentavos: number,
  ): ParticipanteTransaccion {
    return {
      userId: titular.id,
      nombre: titular.nombre,
      email: titular.email,
      cuentaId: cuenta.id,
      saldoResultante: this.formatearCentavos(saldoResultanteCentavos),
    };
  }

  /**
   * Emite `transaccion.completada` SIEMPRE después del COMMIT. Un error del
   * listener se registra y nunca se relanza (regla 2 de AGENTS.md).
   */
  private emitirTransaccionCompletada(evento: TransaccionCompletadaEvent): void {
    try {
      this.eventEmitter.emit(TRANSACCION_COMPLETADA, evento);
    } catch (error) {
      this.logger.error(
        'Error al emitir transaccion.completada (no afecta la operación)',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}
