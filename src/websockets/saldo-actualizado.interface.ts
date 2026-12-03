import { TipoTransaccion } from '../common/enums/tipo-transaccion.enum';

/**
 * Payload del evento `saldo_actualizado` (HU-02).
 *
 * El monto y el nuevo saldo viajan como `string` para no perder precisión
 * (regla 4 de AGENTS.md: nunca `float`/`double`). `nuevoSaldo` es el
 * `saldoResultante` del destinatario de la transacción.
 */
export interface SaldoActualizadoPayload {
  tipo: TipoTransaccion;
  monto: string;
  referencia: string;
  nuevoSaldo: string;
  fecha: Date;
}
