const ENTIDADES_HTML: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/**
 * Escapa los caracteres especiales de HTML para evitar inyección al
 * interpolar texto controlado por el usuario (nombre, número de cuenta,
 * referencia, etc.) dentro de una plantilla de correo.
 */
export function escapeHtml(valor: string): string {
  return valor.replace(/[&<>"']/g, (caracter) => ENTIDADES_HTML[caracter]);
}
