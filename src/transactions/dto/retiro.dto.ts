import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, IsPositive } from 'class-validator';

/** Cuerpo de POST /transactions/retiro (solo USUARIO). */
export class RetiroDto {
  @ApiProperty({
    example: 50000,
    description: 'Monto a retirar (mayor que 0, máximo 2 decimales)',
  })
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'El monto debe ser un número con máximo 2 decimales' },
  )
  @IsPositive({ message: 'El monto debe ser mayor que 0' })
  monto: number;
}
