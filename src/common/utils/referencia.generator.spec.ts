import { ReferenciaGenerator } from './referencia.generator';

describe('ReferenciaGenerator', () => {
  const generator = new ReferenciaGenerator();

  it('genera una referencia con formato PF-<año>-<6 dígitos>', () => {
    const anio = new Date().getFullYear();
    expect(generator.generar()).toMatch(new RegExp(`^PF-${anio}-\\d{6}$`));
  });

  it('usa el año indicado cuando se pasa de forma explícita', () => {
    expect(generator.generar(2026)).toMatch(/^PF-2026-\d{6}$/);
  });

  it('genera siempre exactamente 6 dígitos (con ceros a la izquierda)', () => {
    const referencia = generator.generar(2026);
    const digitos = referencia.split('-')[2];
    expect(digitos).toHaveLength(6);
    expect(Number(digitos)).toBeGreaterThanOrEqual(0);
    expect(Number(digitos)).toBeLessThanOrEqual(999999);
  });

  it('cabe en el VARCHAR(20) definido para la columna', () => {
    expect(generator.generar().length).toBeLessThanOrEqual(20);
  });
});
