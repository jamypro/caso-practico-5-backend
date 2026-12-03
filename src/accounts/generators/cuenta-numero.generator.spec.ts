import { CuentaNumeroGenerator } from './cuenta-numero.generator';

describe('CuentaNumeroGenerator', () => {
  const generator = new CuentaNumeroGenerator();

  it('genera un número de cuenta de exactamente 10 dígitos', () => {
    const numero = generator.generar();
    expect(numero).toMatch(/^\d{10}$/);
  });

  it('genera números dentro del rango de 10 dígitos', () => {
    const numero = Number(generator.generar());
    expect(numero).toBeGreaterThanOrEqual(1_000_000_000);
    expect(numero).toBeLessThanOrEqual(9_999_999_999);
  });
});
