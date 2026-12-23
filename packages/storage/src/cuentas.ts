import type { Currency } from '@saldo-disponible/domain';

export interface Cuenta {
  readonly id: string;
  readonly libroId: string;
  readonly nombre: string;
  readonly moneda: Currency;
  readonly saldoInicial: number;
  readonly tasaAnualPorCiento?: number;
  readonly montoMinimo?: number;
  readonly actualizadoEn: number;
}