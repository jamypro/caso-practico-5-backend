import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { Account } from './account.entity';
import {
  AccountMeResponseDto,
  AccountResponseDto,
} from './dto/account-response.dto';
import { CuentaNumeroGenerator } from './generators/cuenta-numero.generator';

const MAX_INTENTOS = 5;

@Injectable()
export class AccountsService {
  constructor(
    @InjectRepository(Account)
    private readonly accountsRepository: Repository<Account>,
    private readonly numeroCuentaGenerator: CuentaNumeroGenerator,
  ) {}

  /**
   * Crea la cuenta de un usuario con saldo 0. Usa el `manager` recibido para
   * participar en la transacción del módulo que lo invoca (p. ej. Auth al
   * registrar). Reintenta la generación del número si colisiona con el UNIQUE.
   */
  async crearCuentaParaUsuario(
    manager: EntityManager,
    userId: number,
  ): Promise<Account> {
    const repository = manager.getRepository(Account);

    for (let intento = 0; intento < MAX_INTENTOS; intento += 1) {
      const numeroCuenta = this.numeroCuentaGenerator.generar();
      const existente = await repository.findOne({
        where: { numeroCuenta },
      });

      if (existente) {
        continue;
      }

      const cuenta = repository.create({
        user: { id: userId },
        numeroCuenta,
        saldo: 0,
      });

      return repository.save(cuenta);
    }

    throw new Error('No se pudo generar un número de cuenta único');
  }

  /** Cuenta del usuario autenticado (GET /accounts/me). */
  async obtenerCuentaDelUsuario(userId: number): Promise<AccountMeResponseDto> {
    const cuenta = await this.accountsRepository.findOne({
      where: { user: { id: userId } },
    });

    if (!cuenta) {
      throw new NotFoundException('No existe una cuenta para este usuario');
    }

    return { numeroCuenta: cuenta.numeroCuenta, saldo: cuenta.saldo };
  }

  /** Listado administrativo (GET /accounts, solo ADMIN). */
  async listar(): Promise<AccountResponseDto[]> {
    const cuentas = await this.accountsRepository.find({ order: { id: 'ASC' } });

    return cuentas.map((cuenta) => ({
      id: cuenta.id,
      userId: cuenta.userId,
      numeroCuenta: cuenta.numeroCuenta,
      saldo: cuenta.saldo,
    }));
  }
}
