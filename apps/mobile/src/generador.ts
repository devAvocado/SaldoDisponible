import { crearMoneda, instanciasVencidas } from '@saldo-disponible/domain';
import type { IngresoRecurrente as SerieDominio } from '@saldo-disponible/domain';
import type { IngresoRecurrente, LocalStore } from '@saldo-disponible/storage';

export function serieADominio(serie: IngresoRecurrente): SerieDominio {
  return Object.freeze({
    id: serie.id,
    cuentaId: serie.cuentaId,
    monto: crearMoneda(serie.moneda, serie.monto),
    frecuencia: serie.frecuencia,
    fechaInicio: serie.fechaInicio,
    actualizadoEn: serie.actualizadoEn,
  });
}

export async function generarIngresosVencidos(
  store: LocalStore,
  libroId: string,
  fechaHoy: Date | number = new Date(),
): Promise<void> {
  const persistidos = await store.obtenerPorLibro(libroId);
  const idsPersistidos = new Set(persistidos.map((registro) => registro.id));
  const series = await store.obtenerIngresosRecurrentesPorLibro(libroId);
  for (const serie of series) {
    const instancias = instanciasVencidas(serieADominio(serie), fechaHoy);
    for (const instancia of instancias) {
      if (idsPersistidos.has(instancia.id)) {
        continue;
      }
      await store.guardar({
        id: instancia.id,
        libroId,
        moneda: instancia.monto.currency,
        monto: instancia.monto.amount,
        tipoDeMovimiento: 'ingreso',
        fecha: instancia.fecha,
        cuentaId: instancia.cuentaId,
        actualizadoEn: instancia.fecha,
      });
    }
  }
}