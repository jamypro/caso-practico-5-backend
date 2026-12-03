import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { TipoTransaccion } from '../common/enums/tipo-transaccion.enum';
import {
  TRANSACCION_COMPLETADA,
  USUARIO_REGISTRADO,
} from '../common/events/eventos';
import type {
  ParticipanteTransaccion,
  TransaccionCompletadaEvent,
  UsuarioRegistradoEvent,
} from '../common/events/eventos';
import { MailService } from './mail.service';
import { plantillaBienvenida } from './templates/bienvenida.template';
import { plantillaComprobante } from './templates/comprobante.template';

const ASUNTO_BIENVENIDA = 'Bienvenido a PayFlow';
const ESTADO_ACTIVO = 'Activa';

const RECOMENDACIONES_BASICAS = [
  'No compartas tu contraseña con nadie.',
  'Revisa tus movimientos con frecuencia.',
  'Mantén actualizado tu correo de contacto.',
];

const asuntoComprobante = (referencia: string): string =>
  `Comprobante de transacción ${referencia}`;

/**
 * Escucha los eventos internos emitidos DESPUÉS del COMMIT y dispara los
 * correos transaccionales (RF-03 y RF-04).
 *
 * - `usuario.registrado` → correo de bienvenida (HU-03).
 * - `transaccion.completada` → comprobante (HU-04): depósito al titular de la
 *   cuenta destino, retiro al titular de la cuenta origen y transferencia a
 *   emisor y receptor, cada uno con su saldo resultante.
 *
 * Usa los campos `origen`/`destino` del evento (nunca consulta la base de
 * datos). Todo va en try/catch con Logger y no se relanza: un fallo de SMTP
 * nunca revierte el registro ni la transacción (regla 2 de AGENTS.md).
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(private readonly mailService: MailService) {}

  @OnEvent(USUARIO_REGISTRADO)
  manejarUsuarioRegistrado(evento: UsuarioRegistradoEvent): void {
    try {
      const html = plantillaBienvenida({
        nombre: evento.nombre,
        numeroCuenta: evento.numeroCuenta,
        estado: ESTADO_ACTIVO,
        recomendaciones: RECOMENDACIONES_BASICAS,
      });

      this.mailService.enviar(evento.email, ASUNTO_BIENVENIDA, html);
    } catch (error) {
      this.logger.error(
        'Error al preparar el correo de bienvenida (no afecta el registro)',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  @OnEvent(TRANSACCION_COMPLETADA)
  manejarTransaccionCompletada(evento: TransaccionCompletadaEvent): void {
    try {
      if (evento.tipo === TipoTransaccion.TRANSFERENCIA) {
        this.enviarComprobante(evento, evento.origen);
        this.enviarComprobante(evento, evento.destino);
        return;
      }

      // Depósito → titular de la cuenta destino; retiro → titular del origen.
      const participante =
        evento.tipo === TipoTransaccion.DEPOSITO
          ? evento.destino
          : evento.origen;
      this.enviarComprobante(evento, participante);
    } catch (error) {
      this.logger.error(
        'Error al preparar el comprobante (no afecta la transacción)',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  private enviarComprobante(
    evento: TransaccionCompletadaEvent,
    participante: ParticipanteTransaccion | null,
  ): void {
    if (!participante) {
      return;
    }

    const html = plantillaComprobante({
      referencia: evento.referencia,
      tipo: evento.tipo,
      monto: evento.monto,
      fecha: evento.fecha,
      saldoActualizado: participante.saldoResultante,
    });

    this.mailService.enviar(
      participante.email,
      asuntoComprobante(evento.referencia),
      html,
    );
  }
}
