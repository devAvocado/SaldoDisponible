import { signal } from '@angular/core';
import { CATEGORIAS_DEFAULT } from '@saldo-disponible/domain';
import type { Cuenta, Currency, Money, TipoDeTarjeta } from '@saldo-disponible/domain';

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
  readonly actualizadoEn: number;
}

export interface CategoriaMemoria {
  readonly id: string;
  readonly nombre: string;
  readonly actualizadoEn: number;
}

export interface SubcategoriaMemoria {
  readonly id: string;
  readonly categoriaId: string;
  readonly nombre: string;
  readonly actualizadoEn: number;
}

export interface TarjetaMemoria {
  readonly id: string;
  readonly nombre: string;
  readonly tipo: TipoDeTarjeta;
  readonly moneda: Currency;
  readonly diaDeCorte: number;
  readonly limite: number | null;
  readonly diasDeGracia: number | null;
  readonly cuentaId: string | null;
  readonly actualizadoEn: number;
}

export const cuentas = signal<readonly Cuenta[]>([]);

export const ingresos = signal<readonly IngresoMemoria[]>([]);

export const gastos = signal<readonly GastoMemoria[]>([]);

export const categorias = signal<readonly CategoriaMemoria[]>([]);

export const subcategorias = signal<readonly SubcategoriaMemoria[]>([]);

export const tarjetas = signal<readonly TarjetaMemoria[]>([]);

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

export function guardarCategoria(categoria: CategoriaMemoria): void {
  const porId = new Map<string, CategoriaMemoria>();
  for (const existente of categorias()) {
    porId.set(existente.id, existente);
  }
  porId.set(categoria.id, categoria);
  categorias.set([...porId.values()]);
}

export function eliminarCategoria(id: string): void {
  categorias.set(categorias().filter((categoria) => categoria.id !== id));
}

export function guardarSubcategoria(subcategoria: SubcategoriaMemoria): void {
  const porId = new Map<string, SubcategoriaMemoria>();
  for (const existente of subcategorias()) {
    porId.set(existente.id, existente);
  }
  porId.set(subcategoria.id, subcategoria);
  subcategorias.set([...porId.values()]);
}

export function eliminarSubcategoria(id: string): void {
  subcategorias.set(subcategorias().filter((subcategoria) => subcategoria.id !== id));
}

export function guardarTarjeta(tarjeta: TarjetaMemoria): void {
  const porId = new Map<string, TarjetaMemoria>();
  for (const existente of tarjetas()) {
    porId.set(existente.id, existente);
  }
  porId.set(tarjeta.id, tarjeta);
  tarjetas.set([...porId.values()]);
}

export function eliminarTarjeta(id: string): void {
  tarjetas.set(tarjetas().filter((tarjeta) => tarjeta.id !== id));
}

export function sembrarCatalogoDefault(): void {
  if (categorias().length === 0) {
    for (const nombre of CATEGORIAS_DEFAULT) {
      guardarCategoria({ id: nuevaId('categoria'), nombre, actualizadoEn: Date.now() });
    }
  }
}

sembrarCatalogoDefault();