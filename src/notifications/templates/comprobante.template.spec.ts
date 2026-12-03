import { plantillaComprobante } from './comprobante.template';

describe('plantillaComprobante (RF-04)', () => {
  it('contiene referencia, tipo, monto en formato COP, fecha/hora exacta y saldo actualizado', () => {
    const html = plantillaComprobante({
      referencia: 'PF-2026-000123',
      tipo: 'TRANSFERENCIA',
      monto: '50000.00',
      fecha: new Date(2026, 10, 29, 10, 30, 45),
      saldoActualizado: '150000.00',
    });

    expect(html).toContain('PF-2026-000123');
    expect(html).toContain('TRANSFERENCIA');
    expect(html).toContain('$ 50.000,00');
    expect(html).toContain('29/11/2026, 10:30:45');
    expect(html).toContain('$ 150.000,00');
  });

  it('escapa el texto del usuario', () => {
    const html = plantillaComprobante({
      referencia: '<b>PF-2026-000124</b>',
      tipo: 'DEPOSITO',
      monto: '10.00',
      fecha: new Date(2026, 0, 1, 0, 0, 0),
      saldoActualizado: '10.00',
    });

    expect(html).not.toContain('<b>PF-2026');
    expect(html).toContain('&lt;b&gt;PF-2026-000124&lt;/b&gt;');
  });
});
