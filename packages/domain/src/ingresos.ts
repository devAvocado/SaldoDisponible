import type { Currency, Money } from './money.ts';
import { crearMoneda, sumar } from './money.ts';

export type TipoDeMovimiento = 'ingreso' | 'gasto';

export type Frecuencia = 'semanal' | 'quincenal' | 'mensual';

export interface IngresoPuntual {
  readonly id: string;
  readonly cuentaId: string;
  readonly monto: Money;
  readonly fecha: number;
  readonly actualizadoEn: number;
}

export interface IngresoRecurrente {
  readonly id: string;
  readonly cuentaId: string;
  readonly monto: Money;
  readonly frecuencia: Frecuencia;
  readonly fechaInicio: number;
  readonly actualizadoEn: number;
}

export interface InstanciaIngreso {
  readonly id: string;
  readonly cuentaId: string;
  readonly monto: Money;
  readonly fecha: number;
}

const DIA_MS = 86_400_000;

const DIAS_DE_MES = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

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

function descomponer(ms: number): { anio: number; mes: number; dia: number } {
  const momento = new Date(ms);
  return {
    anio: momento.getUTCFullYear(),
    mes: momento.getUTCMonth(),
    dia: momento.getUTCDate(),
  };
}

function diasEnMes(anio: number, mes: number): number {
  const dias = DIAS_DE_MES[mes];
  if (dias === undefined) {
    throw new Error('El mes debe estar entre 0 y 11');
  }
  return mes === 1 && esBisiesto(anio) ? 29 : dias;
}

function esBisiesto(anio: number): boolean {
  return anio % 4 === 0 && (anio % 100 !== 0 || anio % 400 === 0);
}

function finDelMes(ms: number): number {
  const { anio, mes } = descomponer(ms);
  return Date.UTC(anio, mes, diasEnMes(anio, mes));
}

function validarMontoDeIngreso(monto: Money): void {
  if (!Number.isSafeInteger(monto.amount) || monto.amount <= 0) {
    throw new Error('El monto del ingreso debe ser un entero mayor que cero');
  }
}

function validarActualizadoEn(actualizadoEn: number): void {
  if (!Number.isSafeInteger(actualizadoEn)) {
    throw new Error('actualizadoEn debe ser un entero seguro');
  }
}

export function crearIngresoPuntual(
  id: string,
  monto: Money,
  cuentaId: string,
  fecha: Date | number,
  actualizadoEn = Date.now(),
): IngresoPuntual {
  if (!esIdentificadorValido(id)) {
    throw new Error('El ingreso debe tener un id no vacío');
  }
  validarMontoDeIngreso(monto);
  if (!esIdentificadorValido(cuentaId)) {
    throw new Error('El ingreso debe estar asignado a una cuenta con id no vacío');
  }
  const fechaEnMs = aMedianocheUtc(fecha);
  validarActualizadoEn(actualizadoEn);
  return Object.freeze({ id, cuentaId, monto, fecha: fechaEnMs, actualizadoEn });
}

export function crearIngresoRecurrente(
  id: string,
  monto: Money,
  cuentaId: string,
  frecuencia: Frecuencia,
  fechaInicio: Date | number,
  actualizadoEn = Date.now(),
): IngresoRecurrente {
  if (!esIdentificadorValido(id)) {
    throw new Error('El ingreso recurrente debe tener un id no vacío');
  }
  validarMontoDeIngreso(monto);
  if (!esIdentificadorValido(cuentaId)) {
    throw new Error('El ingreso recurrente debe estar asignado a una cuenta con id no vacío');
  }
  if (frecuencia !== 'semanal' && frecuencia !== 'quincenal' && frecuencia !== 'mensual') {
    throw new Error('La frecuencia debe ser semanal, quincenal o mensual');
  }
  const inicioEnMs = aMedianocheUtc(fechaInicio);
  validarActualizadoEn(actualizadoEn);
  return Object.freeze({ id, cuentaId, monto, frecuencia, fechaInicio: inicioEnMs, actualizadoEn });
}

function primeraInstanciaQuincenal(inicio: { anio: number; mes: number; dia: number }): number {
  if (inicio.dia === 1) {
    return Date.UTC(inicio.anio, inicio.mes, 1);
  }
  if (inicio.dia <= 15) {
    return Date.UTC(inicio.anio, inicio.mes, 15);
  }
  return Date.UTC(inicio.anio, inicio.mes + 1, 1);
}

export function instanciasVencidas(
  serie: IngresoRecurrente,
  fechaHoy: Date | number,
): readonly InstanciaIngreso[] {
  const inicio = descomponer(serie.fechaInicio);
  const horizonte = finDelMes(aMedianocheUtc(fechaHoy));
  const fechas: number[] = [];
  if (serie.frecuencia === 'semanal') {
    let actual = serie.fechaInicio;
    while (actual <= horizonte) {
      fechas.push(actual);
      actual += 7 * DIA_MS;
    }
  } else if (serie.frecuencia === 'quincenal') {
    let actual = primeraInstanciaQuincenal(inicio);
    if (actual <= horizonte) {
      fechas.push(actual);
      const siguiente = descomponer(actual);
      actual = siguiente.dia === 1
        ? Date.UTC(siguiente.anio, siguiente.mes, 15)
        : Date.UTC(siguiente.anio, siguiente.mes + 1, 1);
      while (actual <= horizonte) {
        fechas.push(actual);
        const paso = descomponer(actual);
        actual = paso.dia === 1
          ? Date.UTC(paso.anio, paso.mes, 15)
          : Date.UTC(paso.anio, paso.mes + 1, 1);
      }
    }
  } else {
    let anio = inicio.anio;
    let mes = inicio.mes;
    for (;;) {
      const dia = Math.min(inicio.dia, diasEnMes(anio, mes));
      const ms = Date.UTC(anio, mes, dia);
      if (ms > horizonte) {
        break;
      }
      fechas.push(ms);
      mes += 1;
      if (mes === 12) {
        mes = 0;
        anio += 1;
      }
    }
  }
  return fechas.map((fecha, indice) =>
    Object.freeze({ id: `${serie.id}#${indice}`, cuentaId: serie.cuentaId, monto: serie.monto, fecha }),
  );
}

export function esInstanciaDeSerie(id: string, serieId: string): boolean {
  return id.startsWith(`${serieId}#`);
}

export function totalDeIngresosPorMoneda(ingresos: readonly Money[]): Money[] {
  const totales = new Map<Currency, Money>();
  for (const monto of ingresos) {
    const previo = totales.get(monto.currency);
    totales.set(
      monto.currency,
      previo === undefined ? monto : sumar(previo, monto),
    );
  }
  return Array.from(totales.values());
}