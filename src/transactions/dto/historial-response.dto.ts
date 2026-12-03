import { ApiProperty } from '@nestjs/swagger';
import { TransaccionDetalleDto } from './transaccion-detalle.dto';

/** Respuesta paginada de GET /transactions/historial. */
export class HistorialResponseDto {
  @ApiProperty({
    type: [TransaccionDetalleDto],
    description: 'Movimientos de la página actual (orden fecha descendente)',
  })
  data: TransaccionDetalleDto[];

  @ApiProperty({ example: 42, description: 'Total de movimientos del usuario' })
  total: number;

  @ApiProperty({ example: 1, description: 'Página solicitada' })
  page: number;

  @ApiProperty({ example: 10, description: 'Límite aplicado' })
  limit: number;
}
