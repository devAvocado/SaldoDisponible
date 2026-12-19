import type { Currency } from '@saldo-disponible/domain';
import type { LocalStore, Registro } from '@saldo-disponible/storage';
import type { DriverSqlite, Fila } from './driver.ts';

const ESQUEMA = `CREATE TABLE IF NOT EXISTS registros (
  id TEXT PRIMARY KEY NOT NULL,
  libroId TEXT NOT NULL,
  moneda TEXT NOT NULL,
  monto INTEGER NOT NULL CHECK (typeof(monto) = 'integer'),
  actualizadoEn INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_registros_libro_actualizadoEn ON registros (libroId, actualizadoEn);`;

const GUARDAR_SQL = `INSERT INTO registros (id, libroId, moneda, monto, actualizadoEn)
VALUES (?, ?, ?, ?, ?)
ON CONFLICT(id) DO UPDATE SET
  libroId = excluded.libroId,
  moneda = excluded.moneda,
  monto = excluded.monto,
  actualizadoEn = excluded.actualizadoEn
WHERE excluded.actualizadoEn >= registros.actualizadoEn`;

const POR_LIBRO_SQL = `SELECT id, libroId, moneda, monto, actualizadoEn
FROM registros WHERE libroId = ? ORDER BY actualizadoEn, id`;

const CAMBIOS_DESDE_SQL = `SELECT id, libroId, moneda, monto, actualizadoEn
FROM registros WHERE libroId = ? AND actualizadoEn > ? ORDER BY actualizadoEn, id`;

const ELIMINAR_SQL = `DELETE FROM registros WHERE id = ?`;

function validarEnteroSeguro(campo: string, valor: number): void {
  if (!Number.isSafeInteger(valor)) {
    throw new Error(
      `El campo ${campo} debe ser un entero seguro: el dinero va en minor units enteras por moneda y los timestamps en milisegundos desde epoch.`,
    );
  }
}

function filaARegistro(fila: Fila): Registro {
  return Object.freeze({
    id: fila['id'] as string,
    libroId: fila['libroId'] as string,
    moneda: fila['moneda'] as Currency,
    monto: fila['monto'] as number,
    actualizadoEn: fila['actualizadoEn'] as number,
  });
}

export class SqliteLocalStore implements LocalStore {
  private readonly driver: DriverSqlite;

  constructor(driver: DriverSqlite) {
    this.driver = driver;
    this.driver.ejecuta(ESQUEMA);
  }

  async guardar(registro: Registro): Promise<void> {
    validarEnteroSeguro('monto', registro.monto);
    validarEnteroSeguro('actualizadoEn', registro.actualizadoEn);
    this.driver.escribe(GUARDAR_SQL, [
      registro.id,
      registro.libroId,
      registro.moneda,
      registro.monto,
      registro.actualizadoEn,
    ]);
  }

  async obtenerPorLibro(libroId: string): Promise<Registro[]> {
    return this.driver.lee(POR_LIBRO_SQL, [libroId]).map(filaARegistro);
  }

  async obtenerCambiosDesde(libroId: string, desdeTimestamp: number): Promise<Registro[]> {
    return this.driver.lee(CAMBIOS_DESDE_SQL, [libroId, desdeTimestamp]).map(filaARegistro);
  }

  async eliminar(registroId: string): Promise<void> {
    this.driver.escribe(ELIMINAR_SQL, [registroId]);
  }
}