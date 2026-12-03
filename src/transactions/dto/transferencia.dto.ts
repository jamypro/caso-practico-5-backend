import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, IsPositive, IsString, Matches } from 'class-validator';

/** Cuerpo de POST /transactions/transferencia (autenticado). */
export class TransferenciaDto {
  @ApiProperty({
    example: '3182947561',
    description: 'Número de cuenta destino (10 dígitos)',
  })
  @IsString({ message: 'El número de cuenta debe ser texto' })
  @Matches(/^\d{10}$/, {
    message: 'El número de cuenta debe tener 10 dígitos',
  })
  numeroCuentaDestino: string;

  @ApiProperty({
    example: 50000,
    description: 'Monto a transferir (mayor que 0, máximo 2 decimales)',
  })
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'El monto debe ser un número con máximo 2 decimales' },
  )
  @IsPositive({ message: 'El monto debe ser mayor que 0' })
  monto: number;
}
