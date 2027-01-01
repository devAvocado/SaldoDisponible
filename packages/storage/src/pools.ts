import type { Currency } from '@saldo-disponible/domain';

export interface Pool {
  readonly id: string;
  readonly libroId: string;
  readonly nombre: string;
  readonly moneda: Currency;
  readonly limite: number;
  readonly actualizadoEn: number;
}