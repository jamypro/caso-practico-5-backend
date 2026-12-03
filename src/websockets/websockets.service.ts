import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { TRANSACCION_COMPLETADA } from '../common/events/eventos';
import type { TransaccionCompletadaEvent } from '../common/events/eventos';
import { PayFlowGateway } from './payflow.gateway';
import type { SaldoActualizadoPayload } from './saldo-actualizado.interface';

/**
 * Escucha `transaccion.completada` (emitido DESPUÉS del COMMIT) y notifica en
 * tiempo real al destinatario (RF-02 / HU-02).
 *
 * Un fallo de Socket.io nunca revierte la transacción: todo va en try/catch
 * con `Logger` y no se relanza (regla 2 de AGENTS.md).
 */
@Injectable()
export class WebsocketsService {
  private readonly logger = new Logger(WebsocketsService.name);

  constructor(private readonly gateway: PayFlowGateway) {}

  @OnEvent(TRANSACCION_COMPLETADA)
  manejarTransaccionCompletada(evento: TransaccionCompletadaEvent): void {
    try {
      // Solo se notifica al destinatario. En depósito/retiro `destino` es null.
      if (!evento.destino) {
        return;
      }

      const payload: SaldoActualizadoPayload = {
        tipo: evento.tipo,
        monto: evento.monto,
        referencia: evento.referencia,
        nuevoSaldo: evento.destino.saldoResultante,
        fecha: evento.fecha,
      };

      this.gateway.emitirSaldoActualizado(evento.destino.userId, payload);
    } catch (error) {
      this.logger.error(
        'Error al emitir saldo_actualizado (no afecta la transacción)',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}
