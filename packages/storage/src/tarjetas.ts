import type { Currency, TipoDeTarjeta } from '@saldo-disponible/domain';

export interface Tarjeta {
  readonly id: string;
  readonly libroId: string;
  readonly nombre: string;
  readonly tipo: TipoDeTarjeta;
  readonly moneda: Currency;
  readonly diaDeCorte: number;
  readonly limite: number | null;
  readonly diasDeGracia: number | null;
  readonly cuentaId: string | null;
  readonly actualizadoEn: number;
}
