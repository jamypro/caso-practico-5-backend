import { escapeHtml } from './escape-html';
import { formatearFechaHora, formatearMontoCop } from './formato-cop';

export interface ComprobanteDatos {
  /** Referencia con formato PF-AAAA-XXXXXX. */
  referencia: string;
  /** Tipo de transacción (DEPOSITO, RETIRO, TRANSFERENCIA). */
  tipo: string;
  /** Monto DECIMAL(15,2) como string para no perder precisión. */
  monto: string;
  /** Fecha y hora exacta de la transacción. */
  fecha: Date;
  /** Saldo actualizado DECIMAL(15,2) como string. */
  saldoActualizado: string;
}

/**
 * Plantilla de comprobante de transacción (RF-04 / HU-04).
 * Incluye referencia, tipo, monto en formato COP, fecha/hora exacta y saldo
 * actualizado. Todo texto se escapa para evitar inyección de HTML.
 */
export function plantillaComprobante(datos: ComprobanteDatos): string {
  return `<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Comprobante de transacción</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f3f4f6;font-family:Arial,Helvetica,sans-serif;color:#1f2937;">
    <div style="max-width:600px;margin:0 auto;padding:24px;">
      <div style="background-color:#0f766e;padding:24px;border-radius:12px 12px 0 0;">
        <h1 style="margin:0;color:#ffffff;font-size:20px;">Comprobante de transacción</h1>
      </div>
      <div style="background-color:#ffffff;padding:24px;border-radius:0 0 12px 12px;">
        <table style="width:100%;border-collapse:collapse;margin:0 0 24px;">
          <tr>
            <td style="padding:12px;border:1px solid #e5e7eb;background-color:#f9fafb;font-weight:bold;">Referencia</td>
            <td style="padding:12px;border:1px solid #e5e7eb;font-family:monospace;">${escapeHtml(datos.referencia)}</td>
          </tr>
          <tr>
            <td style="padding:12px;border:1px solid #e5e7eb;background-color:#f9fafb;font-weight:bold;">Tipo</td>
            <td style="padding:12px;border:1px solid #e5e7eb;">${escapeHtml(datos.tipo)}</td>
          </tr>
          <tr>
            <td style="padding:12px;border:1px solid #e5e7eb;background-color:#f9fafb;font-weight:bold;">Monto</td>
            <td style="padding:12px;border:1px solid #e5e7eb;">${escapeHtml(formatearMontoCop(datos.monto))}</td>
          </tr>
          <tr>
            <td style="padding:12px;border:1px solid #e5e7eb;background-color:#f9fafb;font-weight:bold;">Fecha y hora</td>
            <td style="padding:12px;border:1px solid #e5e7eb;">${escapeHtml(formatearFechaHora(datos.fecha))}</td>
          </tr>
          <tr>
            <td style="padding:12px;border:1px solid #e5e7eb;background-color:#f9fafb;font-weight:bold;">Saldo actualizado</td>
            <td style="padding:12px;border:1px solid #e5e7eb;font-weight:bold;">${escapeHtml(formatearMontoCop(datos.saldoActualizado))}</td>
          </tr>
        </table>
        <p style="margin:0;">Guarda este comprobante para tus registros.</p>
      </div>
    </div>
  </body>
</html>`;
}
