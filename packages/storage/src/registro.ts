import type { Currency } from '@saldo-disponible/domain';

export type UsuarioId = string | null;

export interface Registro {
  readonly id: string;
  readonly libroId: string;
  readonly moneda: Currency;
  readonly monto: number;
  readonly actualizadoEn: number;
}