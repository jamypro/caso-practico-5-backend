/**
 * Utilidades de CORS (RNF-02 / HU-06).
 *
 * `corsOrigins` centraliza el parseo de la variable `CORS_ORIGIN`
 * para que `main.ts` (API REST) y el Gateway de WebSockets (Fase 4)
 * apliquen exactamente la misma lista de orígenes.
 */

/**
 * Separa la variable `CORS_ORIGIN` por comas, recorta cada origen
 * y descarta las entradas vacías.
 *
 * @param corsOrigin Valor crudo de la variable de entorno `CORS_ORIGIN`.
 * @returns Lista de orígenes permitidos.
 */
export function corsOrigins(corsOrigin: string): string[] {
  return corsOrigin
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}
