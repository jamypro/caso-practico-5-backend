import { plantillaBienvenida } from './bienvenida.template';

describe('plantillaBienvenida (RF-03)', () => {
  it('contiene el nombre, el número de cuenta, el estado activo y las recomendaciones', () => {
    const html = plantillaBienvenida({
      nombre: 'Andrea Ortiz',
      numeroCuenta: '1234567890',
      estado: 'Activa',
      recomendaciones: [
        'No compartas tu contraseña con nadie',
        'Revisa tus movimientos con frecuencia',
      ],
    });

    expect(html).toContain('Andrea Ortiz');
    expect(html).toContain('1234567890');
    expect(html).toContain('Activa');
    expect(html).toContain('No compartas tu contraseña con nadie');
    expect(html).toContain('Revisa tus movimientos con frecuencia');
  });

  it('escapa el texto del usuario para evitar inyección de HTML', () => {
    const html = plantillaBienvenida({
      nombre: '<script>alert("xss")</script>',
      numeroCuenta: '123&456<789>',
      estado: 'Activa',
      recomendaciones: ['<img src=x onerror=alert(1)>'],
    });

    expect(html).not.toContain('<script>alert');
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
    expect(html).toContain('123&amp;456&lt;789&gt;');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });
});
