import type { Currency } from './money.ts';

export type TipoDeTarjeta = 'credito' | 'debito';

export interface Tarjeta {
  readonly id: string;
  readonly nombre: string;
  readonly tipo: TipoDeTarjeta;
  readonly moneda: Currency;
  readonly diaDeCorte: number;
  readonly poolId?: string;
  readonly diasDeGracia?: number;
  readonly cuentaId?: string;
  readonly actualizadoEn: number;
}

const DIA_DE_CORTE_DEFECTO = 15;

export function crearTarjeta(
  id: string,
  nombre: string,
  tipo: TipoDeTarjeta,
  moneda: Currency,
  diaDeCorte?: number,
  poolId?: string,
  diasDeGracia?: number,
  cuentaId?: string,
  actualizadoEn = Date.now(),
): Tarjeta {
  if (id.trim().length === 0) {
    throw new Error('La tarjeta debe tener un id no vacío');
  }
  if (nombre.trim().length === 0) {
    throw new Error('La tarjeta debe tener un nombre no vacío');
  }
  if (tipo !== 'credito' && tipo !== 'debito') {
    throw new Error('El tipo de tarjeta debe ser crédito o débito');
  }
  const corte = diaDeCorte ?? DIA_DE_CORTE_DEFECTO;
  if (!Number.isSafeInteger(corte) || corte < 1 || corte > 28) {
    throw new Error('El día de corte debe ser un entero entre 1 y 28');
  }
  if (!Number.isSafeInteger(actualizadoEn)) {
    throw new Error('actualizadoEn debe ser un entero seguro');
  }

  if (tipo === 'credito') {
    if (poolId === undefined || poolId.trim().length === 0) {
      throw new Error('La tarjeta de crédito debe ligarse a un pool de crédito');
    }
    if (diasDeGracia === undefined) {
      throw new Error('La tarjeta de crédito debe tener días de gracia');
    }
    if (!Number.isSafeInteger(diasDeGracia) || diasDeGracia < 0) {
      throw new Error('Los días de gracia deben ser un entero mayor o igual a cero');
    }
    return Object.freeze({
      id,
      nombre,
      tipo,
      moneda,
      diaDeCorte: corte,
      poolId,
      diasDeGracia,
      ...(cuentaId !== undefined && cuentaId.trim().length > 0 ? { cuentaId } : {}),
      actualizadoEn,
    });
  }

  if (poolId !== undefined) {
    throw new Error('La tarjeta de débito no debe tener un pool de crédito');
  }
  if (diasDeGracia !== undefined) {
    throw new Error('La tarjeta de débito no debe tener días de gracia');
  }
  if (cuentaId === undefined || cuentaId.trim().length === 0) {
    throw new Error('La tarjeta de débito debe ligarse a una cuenta');
  }
  return Object.freeze({
    id,
    nombre,
    tipo,
    moneda,
    diaDeCorte: corte,
    cuentaId,
    actualizadoEn,
  });
}
