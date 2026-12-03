import { ApiProperty } from '@nestjs/swagger';
import { TipoTransaccion } from '../../common/enums/tipo-transaccion.enum';

/**
 * Respuesta de un depósito, retiro o transferencia.
 * `nuevoSaldo` es el saldo resultante de la cuenta del usuario que ejecuta la
 * operación (en el depósito, la cuenta destino; en retiro y transferencia, la
 * cuenta propia de origen).
 */
export class TransaccionResponseDto {
  @ApiProperty({ enum: TipoTransaccion, example: TipoTransaccion.TRANSFERENCIA })
  tipo: TipoTransaccion;

  @ApiProperty({ example: 50000, description: 'Monto de la operación' })
  monto: number;

  @ApiProperty({ example: 'PF-2026-482913', description: 'Referencia única' })
  referencia: string;

  @ApiProperty({
    example: 150000,
    description: 'Saldo resultante de la cuenta propia (DECIMAL(15,2))',
  })
  nuevoSaldo: number;

  @ApiProperty({
    type: String,
    format: 'date-time',
    example: '2026-12-02T10:00:00.000Z',
    description: 'Fecha y hora de la operación',
  })
  fecha: Date;
}
