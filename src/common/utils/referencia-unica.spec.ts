import { ReferenciaGenerator } from './referencia.generator';
import { generarReferenciaUnica } from './referencia-unica';

describe('generarReferenciaUnica', () => {
  const generator = new ReferenciaGenerator();

  it('devuelve la referencia cuando no hay colisión', async () => {
    const referencia = await generarReferenciaUnica(generator, async () => false);
    expect(referencia).toMatch(/^PF-\d{4}-\d{6}$/);
  });

  it('reintenta cuando la referencia colisiona y devuelve una libre', async () => {
    const generar = jest
      .spyOn(generator, 'generar')
      .mockReturnValueOnce('PF-2026-111111')
      .mockReturnValueOnce('PF-2026-222222')
      .mockReturnValueOnce('PF-2026-333333');

    const existeReferencia = jest.fn(async (referencia: string) =>
      ['PF-2026-111111', 'PF-2026-222222'].includes(referencia),
    );

    const resultado = await generarReferenciaUnica(generator, existeReferencia);

    expect(resultado).toBe('PF-2026-333333');
    expect(generar).toHaveBeenCalledTimes(3);
    expect(existeReferencia).toHaveBeenCalledTimes(3);

    generar.mockRestore();
  });

  it('lanza un error tras agotar el número máximo de intentos', async () => {
    await expect(
      generarReferenciaUnica(generator, async () => true, 5),
    ).rejects.toThrow('No se pudo generar una referencia única');
  });

  it('respeta el máximo de intentos sin reintentar de más', async () => {
    const existeReferencia = jest.fn(async () => true);

    await expect(
      generarReferenciaUnica(generator, existeReferencia, 3),
    ).rejects.toThrow('No se pudo generar una referencia única');

    expect(existeReferencia).toHaveBeenCalledTimes(3);
  });
});
