export function formatearFecha(ms: number): string {
  const momento = new Date(ms);
  const dia = String(momento.getUTCDate()).padStart(2, '0');
  const mes = String(momento.getUTCMonth() + 1).padStart(2, '0');
  return `${dia}/${mes}/${momento.getUTCFullYear()}`;
}