import { Injectable } from '@nestjs/common';

const CANTIDAD_DIGITOS = 6;
const VALOR_MAXIMO = 10 ** CANTIDAD_DIGITOS - 1; // 999999

/**
 * Genera referencias de transacción con formato `PF-<año actual>-<6 dígitos>`.
 * Ejemplo: `PF-2026-482913`.
 *
 * Los 6 dígitos son aleatorios. La unicidad se garantiza con reintento en
 * {@link generarReferenciaUnica} (el UNIQUE sobre `referencia` es la última defensa).
 */
@Injectable()
export class ReferenciaGenerator {
  generar(anio: number = new Date().getFullYear()): string {
    const aleatorio = Math.floor(Math.random() * (VALOR_MAXIMO + 1))
      .toString()
      .padStart(CANTIDAD_DIGITOS, '0');

    return `PF-${anio}-${aleatorio}`;
  }
}
