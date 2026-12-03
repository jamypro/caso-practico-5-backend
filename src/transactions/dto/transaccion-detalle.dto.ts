import { ApiProperty } from '@nestjs/swagger';
import { TipoTransaccion } from '../../common/enums/tipo-transaccion.enum';

/**
 * Detalle de un movimiento (comprobante / elemento del historial).
 * Los montos se exponen como `number` (DECIMAL(15,2)).
 */
export class TransaccionDetalleDto {
  @ApiProperty({ example: 'PF-2026-482913', description: 'Referencia única' })
  referencia: string;

  @ApiProperty({ enum: TipoTransaccion, example: TipoTransaccion.TRANSFERENCIA })
  tipo: TipoTransaccion;

  @ApiProperty({ example: 50000, description: 'Monto de la operación' })
  monto: number;

  @ApiProperty({
    type: String,
    format: 'date-time',
    example: '2026-12-02T10:00:00.000Z',
    description: 'Fecha y hora de la operación',
  })
  fecha: Date;

  @ApiProperty({
    example: '3182947561',
    nullable: true,
    description: 'Número de cuenta origen (null en depósitos)',
  })
  numeroCuentaOrigen: string | null;

  @ApiProperty({
    example: '3182947562',
    nullable: true,
    description: 'Número de cuenta destino (null en retiros)',
  })
  numeroCuentaDestino: string | null;

  @ApiProperty({
    example: 150000,
    nullable: true,
    description: 'Saldo resultante de la cuenta origen (null en depósitos)',
  })
  saldoOrigenResultante: number | null;

  @ApiProperty({
    example: 200000,
    nullable: true,
    description: 'Saldo resultante de la cuenta destino (null en retiros)',
  })
  saldoDestinoResultante: number | null;
}
