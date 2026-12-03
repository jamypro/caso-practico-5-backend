import { escapeHtml } from './escape-html';

export interface BienvenidaDatos {
  /** Nombre del titular. */
  nombre: string;
  /** Número de cuenta (identificador). */
  numeroCuenta: string;
  /** Estado de la cuenta, p. ej. "Activa". */
  estado: string;
  /** Recomendaciones básicas de seguridad. */
  recomendaciones: string[];
}

/**
 * Plantilla de correo de bienvenida (RF-03 / HU-03).
 * Devuelve un string HTML con estilos en línea. Todo texto provisto por el
 * usuario se escapa para evitar inyección de HTML.
 */
export function plantillaBienvenida(datos: BienvenidaDatos): string {
  const recomendaciones = datos.recomendaciones
    .map(
      (recomendacion) =>
        `<li style="margin:0 0 8px;">${escapeHtml(recomendacion)}</li>`,
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Bienvenido a PayFlow</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f3f4f6;font-family:Arial,Helvetica,sans-serif;color:#1f2937;">
    <div style="max-width:600px;margin:0 auto;padding:24px;">
      <div style="background-color:#0f766e;padding:24px;border-radius:12px 12px 0 0;">
        <h1 style="margin:0;color:#ffffff;font-size:22px;">¡Bienvenido a PayFlow!</h1>
      </div>
      <div style="background-color:#ffffff;padding:24px;border-radius:0 0 12px 12px;">
        <p style="margin:0 0 16px;">Hola <strong>${escapeHtml(datos.nombre)}</strong>,</p>
        <p style="margin:0 0 16px;">Tu cuenta fue creada correctamente. Estos son tus datos:</p>
        <table style="width:100%;border-collapse:collapse;margin:0 0 24px;">
          <tr>
            <td style="padding:12px;border:1px solid #e5e7eb;background-color:#f9fafb;font-weight:bold;">Número de cuenta</td>
            <td style="padding:12px;border:1px solid #e5e7eb;font-family:monospace;">${escapeHtml(datos.numeroCuenta)}</td>
          </tr>
          <tr>
            <td style="padding:12px;border:1px solid #e5e7eb;background-color:#f9fafb;font-weight:bold;">Estado</td>
            <td style="padding:12px;border:1px solid #e5e7eb;color:#059669;font-weight:bold;">${escapeHtml(datos.estado)}</td>
          </tr>
        </table>
        <h2 style="margin:0 0 12px;font-size:16px;">Recomendaciones</h2>
        <ul style="margin:0;padding-left:20px;">${recomendaciones}</ul>
        <p style="margin:24px 0 0;">Gracias por confiar en PayFlow.</p>
      </div>
    </div>
  </body>
</html>`;
}
