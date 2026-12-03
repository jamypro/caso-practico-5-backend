import { ReferenciaGenerator } from './referencia.generator';

const MAX_INTENTOS = 10;

/**
 * Devuelve `true` si la referencia ya existe en `transactions` (colisión contra
 * el UNIQUE). La implementación concreta consulta el repositorio; en pruebas se
 * simula para verificar el reintento sin base de datos.
 */
export type ExisteReferencia = (referencia: string) => Promise<boolean>;

/**
 * Genera una referencia única reintentando mientras {@link existeReferencia}
 * devuelva `true`. Lanza `Error` si tras {@link MAX_INTENTOS} intentos sigue
 * colisionando, para no caer en un bucle infinito.
 */
export async function generarReferenciaUnica(
  generator: ReferenciaGenerator,
  existeReferencia: ExisteReferencia,
  maxIntentos: number = MAX_INTENTOS,
): Promise<string> {
  for (let intento = 0; intento < maxIntentos; intento += 1) {
    const referencia = generator.generar();

    if (!(await existeReferencia(referencia))) {
      return referencia;
    }
  }

  throw new Error('No se pudo generar una referencia única');
}
