import { ValueTransformer } from 'typeorm';

/**
 * Convierte una columna DECIMAL(15,2) a `number` en el código y a string al
 * persistir, para no perder precisión con `float`/`double` (regla 4 de AGENTS.md).
 */
export class DecimalTransformer implements ValueTransformer {
  to(value: number | string | null | undefined): string | null {
    if (value === null || value === undefined) {
      return null;
    }
    return value.toString();
  }

  from(value: string | number | null | undefined): number | null {
    if (value === null || value === undefined) {
      return null;
    }
    return typeof value === 'number' ? value : Number(value);
  }
}
