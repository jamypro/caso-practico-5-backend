/**
 * Utilidades de `trust proxy` (RNF-01).
 *
 * Cuando la API corre detrás de un proxy o Nginx, Express debe confiar en la
 * cabecera `X-Forwarded-For` para que `req.ip` refleje la IP real del cliente
 * y el rate limiting cuente por la IP correcta. La variable `TRUST_PROXY` es
 * opcional: si no está definida, no se configura `trust proxy`.
 */

/**
 * Convierte el valor de la variable `TRUST_PROXY` en el tipo que Express
 * espera para la opción `trust proxy`.
 *
 * - `undefined` o vacío → no se configura nada.
 * - `"true"` / `"false"` → booleano.
 * - número entero (p. ej. `"1"`) → número de saltos de proxy.
 * - cualquier otra cadena (subredes, IPs separadas por coma) → se pasa tal cual.
 */
export function trustProxySetting(
  value: string | undefined,
): boolean | number | string | undefined {
  if (value === undefined) {
    return undefined;
  }

  const normalizado = value.trim();

  if (normalizado === '') {
    return undefined;
  }
  if (normalizado === 'true') {
    return true;
  }
  if (normalizado === 'false') {
    return false;
  }
  if (/^\d+$/.test(normalizado)) {
    return Number(normalizado);
  }

  return normalizado;
}
