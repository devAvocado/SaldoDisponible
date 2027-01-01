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
export { crearTarjeta } from './tarjetas.ts';
export type { TipoDeTarjeta, Tarjeta } from './tarjetas.ts';
export { crearPool, validarLigaduraTarjetaPool, limiteDisponibleDelPool } from './pools.ts';
export type { Pool, GastoDeTarjeta } from './pools.ts';
export {
  crearIngresoPuntual,
  crearIngresoRecurrente,
  instanciasVencidas,
  esInstanciaDeSerie,
  totalDeIngresosPorMoneda,
} from './ingresos.ts';
export type {
  TipoDeMovimiento,
  Frecuencia,
  IngresoPuntual,
  IngresoRecurrente,
  InstanciaIngreso,
} from './ingresos.ts';
export { crearGasto, CATEGORIAS_DEFAULT, totalDeGastosPorMoneda } from './gastos.ts';
export type { Gasto } from './gastos.ts';

export function saludoDesdeDominio(): string {
  return 'Hola desde el dominio';
}