export {
  crearMoneda,
  sumar,
  restar,
  repartirEnPeriodos,
  convertir,
} from './money.ts';
export type { Currency, Money } from './money.ts';
export { crearCuenta, saldosPorMoneda, estimacionAnual } from './cuentas.ts';
export type { Cuenta } from './cuentas.ts';

export function saludoDesdeDominio(): string {
  return 'Hola desde el dominio';
}