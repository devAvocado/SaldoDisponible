import type { Currency, TipoDeMovimiento } from '@saldo-disponible/domain';

export type UsuarioId = string | null;

export interface Registro {
  readonly id: string;
  readonly libroId: string;
  readonly moneda: Currency;
  readonly monto: number;
  readonly tipoDeMovimiento: TipoDeMovimiento;
  readonly fecha: number;
  readonly cuentaId: string;
  readonly actualizadoEn: number;
  readonly categoria?: string;
  readonly subcategoria?: string;
  readonly detalle?: string;
  readonly comercio?: string;
}