import type { Currency, Frecuencia } from '@saldo-disponible/domain';

export interface IngresoRecurrente {
  readonly id: string;
  readonly libroId: string;
  readonly cuentaId: string;
  readonly monto: number;
  readonly moneda: Currency;
  readonly frecuencia: Frecuencia;
  readonly fechaInicio: number;
  readonly actualizadoEn: number;
}