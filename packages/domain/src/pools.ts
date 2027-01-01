import type { Currency, Money } from './money.ts';
import { restar } from './money.ts';
import type { Tarjeta } from './tarjetas.ts';

export interface Pool {
  readonly id: string;
  readonly nombre: string;
  readonly moneda: Currency;
  readonly limiteCredito: Money;
  readonly actualizadoEn: number;
}

export interface GastoDeTarjeta {
  readonly tarjetaId: string;
  readonly monto: Money;
}

export function crearPool(
  id: string,
  nombre: string,
  moneda: Currency,
  limiteCredito: Money,
  actualizadoEn = Date.now(),
): Pool {
  if (id.trim().length === 0) {
    throw new Error('El pool debe tener un id no vacío');
  }
  if (nombre.trim().length === 0) {
    throw new Error('El pool debe tener un nombre no vacío');
  }
  if (!Number.isSafeInteger(actualizadoEn)) {
    throw new Error('actualizadoEn debe ser un entero seguro');
  }
  if (limiteCredito.currency !== moneda) {
    throw new Error('El límite del pool debe ser de la misma moneda que el pool');
  }
  if (limiteCredito.amount < 0) {
    throw new Error('El límite del pool debe ser un entero mayor o igual a cero');
  }
  return Object.freeze({ id, nombre, moneda, limiteCredito, actualizadoEn });
}

export function validarLigaduraTarjetaPool(tarjeta: Tarjeta, pool: Pool): void {
  if (tarjeta.tipo !== 'credito') {
    throw new Error('Solo las tarjetas de crédito se ligan a un pool de crédito');
  }
  if (tarjeta.moneda !== pool.moneda) {
    throw new Error('El pool debe ser de la misma moneda que la tarjeta');
  }
}

export function limiteDisponibleDelPool(
  pool: Pool,
  tarjetasDelPool: readonly Tarjeta[],
  gastosDeSusTarjetas: readonly GastoDeTarjeta[],
): Money {
  const idsDelPool = new Set(tarjetasDelPool.map((t) => t.id));
  let disponible = pool.limiteCredito;
  for (const gasto of gastosDeSusTarjetas) {
    if (!idsDelPool.has(gasto.tarjetaId)) {
      throw new Error('El gasto es de una tarjeta que no está en el pool');
    }
    disponible = restar(disponible, gasto.monto);
  }
  return disponible;
}