/**
 * Constantes compartidas del módulo de WebSockets (RF-01 / RF-02).
 */

/** Prefijo de las salas privadas por usuario. La sala sale SOLO del token. */
export const PREFIJO_SALA = 'user_';

/** Evento que recibe el destinatario de una transacción (HU-02). */
export const EVENTO_SALDO_ACTUALIZADO = 'saldo_actualizado';

/** Evento emitido cuando el handshake no aporta un token válido (HU-01). */
export const EVENTO_ERROR_AUTORIZACION = 'error_autorizacion';

/**
 * Sala privada de un usuario: `user_{userId}`.
 * Ningún cliente puede elegirla ni unirse a salas de otros usuarios.
 */
export function salaDeUsuario(userId: number): string {
  return `${PREFIJO_SALA}${userId}`;
}
