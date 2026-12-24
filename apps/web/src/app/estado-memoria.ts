import { signal } from '@angular/core';
import type { Cuenta, Money } from '@saldo-disponible/domain';

export interface IngresoMemoria {
  readonly id: string;
  readonly cuentaId: string;
  readonly monto: Money;
  readonly fecha: number;
  readonly etiqueta: string | null;
}

export interface GastoMemoria {
  readonly id: string;
  readonly cuentaId: string;
  readonly monto: Money;
  readonly fecha: number;
  readonly categoria: string;
  readonly subcategoria?: string;
  readonly detalle?: string;
  readonly comercio?: string;
}

export const cuentas = signal<readonly Cuenta[]>([]);

export const ingresos = signal<readonly IngresoMemoria[]>([]);

export const gastos = signal<readonly GastoMemoria[]>([]);

let contador = 0;

export function nuevaId(prefijo: string): string {
  contador += 1;
  return `${prefijo}-${Date.now().toString(36)}-${contador}`;
}

export function agregarIngresos(nuevos: readonly IngresoMemoria[]): void {
  const porId = new Map<string, IngresoMemoria>();
  for (const ingreso of ingresos()) {
    porId.set(ingreso.id, ingreso);
  }
  for (const ingreso of nuevos) {
    porId.set(ingreso.id, ingreso);
  }
  ingresos.set([...porId.values()]);
}

export function eliminarIngreso(id: string): void {
  ingresos.set(ingresos().filter((ingreso) => ingreso.id !== id));
}

export function agregarGastos(nuevos: readonly GastoMemoria[]): void {
  const porId = new Map<string, GastoMemoria>();
  for (const gasto of gastos()) {
    porId.set(gasto.id, gasto);
  }
  for (const gasto of nuevos) {
    porId.set(gasto.id, gasto);
  }
  gastos.set([...porId.values()]);
}

export function eliminarGasto(id: string): void {
  gastos.set(gastos().filter((gasto) => gasto.id !== id));
}