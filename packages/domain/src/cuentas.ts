import type { Currency, Money } from './money.ts';
import { crearMoneda, sumar } from './money.ts';

export interface Cuenta {
  readonly id: string;
  readonly nombre: string;
  readonly saldoInicial: Money;
  readonly tasaAnualPorCiento?: number;
  readonly montoMinimo?: Money;
  readonly actualizadoEn: number;
}

export function crearCuenta(
  id: string,
  nombre: string,
  saldoInicial: Money,
  tasaAnualPorCiento?: number,
  montoMinimo?: Money,
  actualizadoEn = Date.now(),
): Cuenta {
  if (id.trim().length === 0) {
    throw new Error('La cuenta debe tener un id no vacío');
  }
  if (nombre.trim().length === 0) {
    throw new Error('La cuenta debe tener un nombre no vacío');
  }
  if (saldoInicial.amount < 0) {
    throw new Error('El saldo inicial debe ser un entero mayor o igual a cero');
  }
  if (tasaAnualPorCiento !== undefined && (!Number.isFinite(tasaAnualPorCiento) || tasaAnualPorCiento < 0)) {
    throw new Error('La tasa anual por ciento debe ser un número finito mayor o igual a cero');
  }
  if (montoMinimo !== undefined && montoMinimo.amount < 0) {
    throw new Error('El monto mínimo debe ser un entero mayor o igual a cero');
  }
  if (!Number.isSafeInteger(actualizadoEn)) {
    throw new Error('actualizadoEn debe ser un entero seguro');
  }
  return Object.freeze({
    id,
    nombre,
    saldoInicial,
    ...(tasaAnualPorCiento !== undefined ? { tasaAnualPorCiento } : {}),
    ...(montoMinimo !== undefined ? { montoMinimo } : {}),
    actualizadoEn,
  });
}

export function saldosPorMoneda(cuentas: readonly Cuenta[]): Money[] {
  const totales = new Map<Currency, Money>();
  for (const cuenta of cuentas) {
    const previo = totales.get(cuenta.saldoInicial.currency);
    totales.set(
      cuenta.saldoInicial.currency,
      previo === undefined ? cuenta.saldoInicial : sumar(previo, cuenta.saldoInicial),
    );
  }
  return Array.from(totales.values());
}

export function estimacionAnual(saldo: Money, tasaPorCiento: number): Money {
  if (!Number.isFinite(tasaPorCiento) || tasaPorCiento < 0) {
    throw new Error('La tasa por ciento debe ser un número finito mayor o igual a cero');
  }
  const amount = Math.round((saldo.amount * tasaPorCiento) / 100);
  return crearMoneda(saldo.currency, amount);
}