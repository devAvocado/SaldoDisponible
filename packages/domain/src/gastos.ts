import type { Currency, Money } from './money.ts';
import { sumar } from './money.ts';

export interface Gasto {
  readonly id: string;
  readonly cuentaId: string;
  readonly monto: Money;
  readonly fecha: number;
  readonly categoria: string;
  readonly subcategoria?: string;
  readonly detalle?: string;
  readonly comercio?: string;
  readonly actualizadoEn: number;
}

export const CATEGORIAS_DEFAULT: readonly string[] = Object.freeze([
  'Comestible',
  'Transporte',
  'Entretenimiento',
  'Streaming',
  'Servicios',
  'Vivienda',
  'Educación',
  'Salud',
  'Otros',
  'Comida chatarra',
  'Mascotas',
]);

const DIA_MS = 86_400_000;

function esIdentificadorValido(valor: string): boolean {
  return typeof valor === 'string' && valor.trim().length > 0;
}

function aMedianocheUtc(fecha: Date | number): number {
  if (typeof fecha === 'number') {
    if (!Number.isSafeInteger(fecha) || fecha < 0) {
      throw new Error('La fecha debe ser un entero de milisegundos no negativo');
    }
    const momento = new Date(fecha);
    return Date.UTC(momento.getUTCFullYear(), momento.getUTCMonth(), momento.getUTCDate());
  }
  if (!Number.isFinite(fecha.getTime())) {
    throw new Error('La fecha debe ser una fecha válida del calendario');
  }
  return Date.UTC(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
}

function validarMontoDeGasto(monto: Money): void {
  if (!Number.isSafeInteger(monto.amount) || monto.amount <= 0) {
    throw new Error('El monto del gasto debe ser un entero mayor que cero');
  }
}

function validarActualizadoEn(actualizadoEn: number): void {
  if (!Number.isSafeInteger(actualizadoEn)) {
    throw new Error('actualizadoEn debe ser un entero seguro');
  }
}

export function crearGasto(
  id: string,
  monto: Money,
  cuentaId: string,
  fecha: Date | number,
  categoria: string,
  subcategoria?: string,
  detalle?: string,
  comercio?: string,
  actualizadoEn = Date.now(),
): Gasto {
  if (!esIdentificadorValido(id)) {
    throw new Error('El gasto debe tener un id no vacío');
  }
  validarMontoDeGasto(monto);
  if (!esIdentificadorValido(cuentaId)) {
    throw new Error('El gasto debe estar asignado a una cuenta con id no vacío');
  }
  const fechaEnMs = aMedianocheUtc(fecha);
  if (!esIdentificadorValido(categoria)) {
    throw new Error('El gasto debe tener una categoría no vacía');
  }
  validarActualizadoEn(actualizadoEn);
  return Object.freeze({
    id,
    cuentaId,
    monto,
    fecha: fechaEnMs,
    categoria,
    ...(subcategoria !== undefined ? { subcategoria } : {}),
    ...(detalle !== undefined ? { detalle } : {}),
    ...(comercio !== undefined ? { comercio } : {}),
    actualizadoEn,
  });
}

export function totalDeGastosPorMoneda(gastos: readonly Money[]): Money[] {
  const totales = new Map<Currency, Money>();
  for (const monto of gastos) {
    const previo = totales.get(monto.currency);
    totales.set(
      monto.currency,
      previo === undefined ? monto : sumar(previo, monto),
    );
  }
  return Array.from(totales.values());
}