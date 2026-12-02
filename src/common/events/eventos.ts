import { TipoTransaccion } from '../enums/tipo-transaccion.enum';

/**
 * Contrato compartido de eventos internos.
 * Se emiten con @nestjs/event-emitter SIEMPRE después del COMMIT
 * (regla 2 de AGENTS.md): un fallo en un listener nunca revierte la operación.
 */
export const USUARIO_REGISTRADO = 'usuario.registrado';
export const TRANSACCION_COMPLETADA = 'transaccion.completada';

/**
 * Participante de una transacción (origen o destino de la cuenta afectada).
 */
export interface ParticipanteTransaccion {
  userId: number;
  nombre: string;
  email: string;
  cuentaId: number;
  /** Saldo resultante DECIMAL(15,2), como string para no perder precisión (nunca float). */
  saldoResultante: string;
}

/** Emitido tras registrar un usuario y crear su cuenta (RF-03, bienvenida). */
export interface UsuarioRegistradoEvent {
  userId: number;
  nombre: string;
  email: string;
  numeroCuenta: string;
}

/**
 * Emitido tras el COMMIT de un depósito, retiro o transferencia (RF-02, RF-04).
 * En depósito `origen` es null; en retiro `destino` es null.
 */
export interface TransaccionCompletadaEvent {
  referencia: string;
  tipo: TipoTransaccion;
  /** Monto DECIMAL(15,2), como string para no perder precisión (nunca float). */
  monto: string;
  fecha: Date;
  /** id del usuario que ejecutó la operación (ADMIN en depósitos). */
  ejecutadoPor: number;
  origen: ParticipanteTransaccion | null;
  destino: ParticipanteTransaccion | null;
}
