import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  RelationId,
} from 'typeorm';
import { Account } from '../accounts/account.entity';
import { DecimalTransformer } from '../accounts/transformers/decimal.transformer';
import { TipoTransaccion } from '../common/enums/tipo-transaccion.enum';
import { User } from '../users/user.entity';

/**
 * Movimiento de dinero (depósito, retiro o transferencia).
 * Los montos y saldos se almacenan como DECIMAL(15,2) y se exponen como `number`
 * en el código vía {@link DecimalTransformer} (nunca float/double, regla 4).
 */
@Entity('transactions')
@Check('`monto` > 0')
export class Transaction {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'referencia', length: 20, unique: true })
  referencia: string;

  @Column({ type: 'enum', enum: TipoTransaccion })
  tipo: TipoTransaccion;

  @Column({
    name: 'monto',
    type: 'decimal',
    precision: 15,
    scale: 2,
    transformer: new DecimalTransformer(),
  })
  monto: number;

  /** NULL en depósitos. */
  @ManyToOne(() => Account, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'cuenta_origen_id' })
  cuentaOrigen: Account | null;

  @RelationId((transaction: Transaction) => transaction.cuentaOrigen)
  cuentaOrigenId: number | null;

  /** NULL en retiros. */
  @ManyToOne(() => Account, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'cuenta_destino_id' })
  cuentaDestino: Account | null;

  @RelationId((transaction: Transaction) => transaction.cuentaDestino)
  cuentaDestinoId: number | null;

  @Column({
    name: 'saldo_origen_resultante',
    type: 'decimal',
    precision: 15,
    scale: 2,
    nullable: true,
    transformer: new DecimalTransformer(),
  })
  saldoOrigenResultante: number | null;

  @Column({
    name: 'saldo_destino_resultante',
    type: 'decimal',
    precision: 15,
    scale: 2,
    nullable: true,
    transformer: new DecimalTransformer(),
  })
  saldoDestinoResultante: number | null;

  /** ADMIN en depósitos; titular en retiros/transferencias. */
  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'ejecutado_por' })
  ejecutadoPor: User;

  @RelationId((transaction: Transaction) => transaction.ejecutadoPor)
  ejecutadoPorId: number;

  @CreateDateColumn({ name: 'fecha' })
  fecha: Date;
}
