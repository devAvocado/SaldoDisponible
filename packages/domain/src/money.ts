export type Currency = 'CRC' | 'USD';

export interface Money {
  readonly currency: Currency;
  readonly amount: number;
}

const MINOR_UNITS: Record<Currency, number> = {
  CRC: 1,
  USD: 100,
};

export function crearMoneda(currency: Currency, amount: number): Money {
  if (!Number.isSafeInteger(amount)) {
    throw new Error('El monto debe ser un entero en minor units de su moneda');
  }
  return Object.freeze({ currency, amount });
}

export function sumar(a: Money, b: Money): Money {
  if (a.currency !== b.currency) {
    throw new Error(
      `No se pueden mezclar ${a.currency} con ${b.currency} sin una conversión explícita`,
    );
  }
  return crearMoneda(a.currency, a.amount + b.amount);
}

export function restar(a: Money, b: Money): Money {
  if (a.currency !== b.currency) {
    throw new Error(
      `No se pueden mezclar ${a.currency} con ${b.currency} sin una conversión explícita`,
    );
  }
  return crearMoneda(a.currency, a.amount - b.amount);
}

export function repartirEnPeriodos(monto: Money, periodos: number): Money[] {
  if (!Number.isSafeInteger(periodos) || periodos < 1) {
    throw new Error('Los períodos deben ser un entero mayor o igual a 1');
  }
  const porPeriodo = Math.ceil(monto.amount / periodos);
  return Array.from({ length: periodos }, () => crearMoneda(monto.currency, porPeriodo));
}

export function convertir(monto: Money, rate: number, destino: Currency): Money {
  if (!Number.isFinite(rate) || rate <= 0) {
    throw new Error('El rate de conversión debe ser un número finito mayor que cero');
  }
  if (destino === monto.currency) {
    return monto;
  }
  const amount = Math.round((monto.amount * rate * MINOR_UNITS[destino]) / MINOR_UNITS[monto.currency]);
  return crearMoneda(destino, amount);
}