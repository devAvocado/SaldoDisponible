export {
  crearMoneda,
  sumar,
  restar,
  repartirEnPeriodos,
  convertir,
} from './money.ts';
export type { Currency, Money } from './money.ts';

export function saludoDesdeDominio(): string {
  return 'Hola desde el dominio';
}