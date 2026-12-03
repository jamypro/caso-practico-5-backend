import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  OneToOne,
  PrimaryGeneratedColumn,
  RelationId,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../users/user.entity';
import { DecimalTransformer } from './transformers/decimal.transformer';

@Entity('accounts')
@Check('`saldo` >= 0')
export class Account {
  @PrimaryGeneratedColumn()
  id: number;

  @OneToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @RelationId((account: Account) => account.user)
  userId: number;

  @Column({ name: 'numero_cuenta', length: 20, unique: true })
  numeroCuenta: string;

  @Column({
    name: 'saldo',
    type: 'decimal',
    precision: 15,
    scale: 2,
    default: 0,
    transformer: new DecimalTransformer(),
  })
  saldo: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
