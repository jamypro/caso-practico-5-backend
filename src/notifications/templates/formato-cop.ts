/**
 * Formatea un monto DECIMAL(15,2) (string, p. ej. "50000.00") como moneda COP:
 * separador de miles con punto y decimales con coma, p. ej. "$ 50.000,00".
 * No usa `float`/`double`: trabaja sobre el string decimal exacto (regla 4 de AGENTS.md).
 */
export function formatearMontoCop(monto: string): string {
  const [enteros, decimales = '0'] = monto.split('.');
  const enterosFormateados = enteros.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const decimalesFormateados = decimales.padEnd(2, '0').slice(0, 2);
  return `$ ${enterosFormateados},${decimalesFormateados}`;
}

/**
 * Formatea una fecha como "DD/MM/AAAA, HH:mm:ss" (fecha y hora exactas).
 */
export function formatearFechaHora(fecha: Date): string {
  const dosDigitos = (valor: number): string => String(valor).padStart(2, '0');

  const dia = dosDigitos(fecha.getDate());
  const mes = dosDigitos(fecha.getMonth() + 1);
  const anio = fecha.getFullYear();
  const horas = dosDigitos(fecha.getHours());
  const minutos = dosDigitos(fecha.getMinutes());
  const segundos = dosDigitos(fecha.getSeconds());

  return `${dia}/${mes}/${anio}, ${horas}:${minutos}:${segundos}`;
}
