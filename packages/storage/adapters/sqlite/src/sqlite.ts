import type { Currency, Frecuencia, TipoDeMovimiento, TipoDeTarjeta } from '@saldo-disponible/domain';
import type { Categoria, Cuenta, IngresoRecurrente, LocalStore, Pool, Registro, Subcategoria, Tarjeta } from '@saldo-disponible/storage';
import type { DriverSqlite, Fila } from './driver.ts';

const VERSION_ESQUEMA = 6;

const ESQUEMA = `CREATE TABLE IF NOT EXISTS registros (
  id TEXT PRIMARY KEY NOT NULL,
  libroId TEXT NOT NULL,
  moneda TEXT NOT NULL,
  monto INTEGER NOT NULL CHECK (typeof(monto) = 'integer'),
  tipoDeMovimiento TEXT NOT NULL CHECK (tipoDeMovimiento IN ('ingreso', 'gasto')),
  fecha INTEGER NOT NULL CHECK (typeof(fecha) = 'integer'),
  cuentaId TEXT NOT NULL,
  actualizadoEn INTEGER NOT NULL,
  categoria TEXT,
  subcategoria TEXT,
  detalle TEXT,
  comercio TEXT
);
CREATE INDEX IF NOT EXISTS idx_registros_libro_actualizadoEn ON registros (libroId, actualizadoEn);
CREATE TABLE IF NOT EXISTS cuentas (
  id TEXT PRIMARY KEY NOT NULL,
  libroId TEXT NOT NULL,
  nombre TEXT NOT NULL,
  moneda TEXT NOT NULL,
  saldoInicial INTEGER NOT NULL CHECK (typeof(saldoInicial) = 'integer'),
  tasaAnualPorCiento REAL CHECK (tasaAnualPorCiento IS NULL OR tasaAnualPorCiento >= 0),
  montoMinimo INTEGER CHECK (montoMinimo IS NULL OR typeof(montoMinimo) = 'integer'),
  actualizadoEn INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_cuentas_libro ON cuentas (libroId);
CREATE TABLE IF NOT EXISTS ingresos_recurrentes (
  id TEXT PRIMARY KEY NOT NULL,
  libroId TEXT NOT NULL,
  cuentaId TEXT NOT NULL,
  monto INTEGER NOT NULL CHECK (typeof(monto) = 'integer'),
  moneda TEXT NOT NULL,
  frecuencia TEXT NOT NULL CHECK (frecuencia IN ('semanal', 'quincenal', 'mensual')),
  fechaInicio INTEGER NOT NULL CHECK (typeof(fechaInicio) = 'integer'),
  actualizadoEn INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ingresos_recurrentes_libro ON ingresos_recurrentes (libroId);
CREATE TABLE IF NOT EXISTS categorias (
  id TEXT PRIMARY KEY NOT NULL,
  libroId TEXT NOT NULL,
  nombre TEXT NOT NULL,
  actualizadoEn INTEGER NOT NULL CHECK (typeof(actualizadoEn) = 'integer')
);
CREATE INDEX IF NOT EXISTS idx_categorias_libro ON categorias (libroId);
CREATE TABLE IF NOT EXISTS subcategorias (
  id TEXT PRIMARY KEY NOT NULL,
  libroId TEXT NOT NULL,
  categoriaId TEXT NOT NULL,
  nombre TEXT NOT NULL,
  actualizadoEn INTEGER NOT NULL CHECK (typeof(actualizadoEn) = 'integer')
);
CREATE INDEX IF NOT EXISTS idx_subcategorias_libro ON subcategorias (libroId);
CREATE TABLE IF NOT EXISTS pools (
  id TEXT PRIMARY KEY NOT NULL,
  libroId TEXT NOT NULL,
  nombre TEXT NOT NULL,
  moneda TEXT NOT NULL,
  limite INTEGER NOT NULL CHECK (typeof(limite) = 'integer' AND limite >= 0),
  actualizadoEn INTEGER NOT NULL CHECK (typeof(actualizadoEn) = 'integer')
);
CREATE INDEX IF NOT EXISTS idx_pools_libro ON pools (libroId);
CREATE TABLE IF NOT EXISTS tarjetas (
  id TEXT PRIMARY KEY NOT NULL,
  libroId TEXT NOT NULL,
  nombre TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('credito', 'debito')),
  moneda TEXT NOT NULL,
  diaDeCorte INTEGER NOT NULL CHECK (typeof(diaDeCorte) = 'integer' AND diaDeCorte BETWEEN 1 AND 28),
  poolId TEXT,
  diasDeGracia INTEGER CHECK (diasDeGracia IS NULL OR (typeof(diasDeGracia) = 'integer' AND diasDeGracia >= 0)),
  cuentaId TEXT,
  actualizadoEn INTEGER NOT NULL CHECK (typeof(actualizadoEn) = 'integer'),
  CHECK ((tipo = 'credito' AND poolId IS NOT NULL) OR (tipo = 'debito' AND poolId IS NULL))
);
CREATE INDEX IF NOT EXISTS idx_tarjetas_libro ON tarjetas (libroId);`;

const MIGRACION_V1_A_V2 = `ALTER TABLE registros ADD COLUMN tipoDeMovimiento TEXT NOT NULL DEFAULT 'gasto' CHECK (tipoDeMovimiento IN ('ingreso', 'gasto'));
ALTER TABLE registros ADD COLUMN fecha INTEGER NOT NULL DEFAULT 0 CHECK (typeof(fecha) = 'integer');
ALTER TABLE registros ADD COLUMN cuentaId TEXT NOT NULL DEFAULT '';`;

const MIGRACION_V2_A_V3 = `ALTER TABLE registros ADD COLUMN categoria TEXT;
ALTER TABLE registros ADD COLUMN subcategoria TEXT;
ALTER TABLE registros ADD COLUMN detalle TEXT;
ALTER TABLE registros ADD COLUMN comercio TEXT;`;

const MIGRACION_V5_A_V6 = `CREATE TABLE IF NOT EXISTS pools (
  id TEXT PRIMARY KEY NOT NULL,
  libroId TEXT NOT NULL,
  nombre TEXT NOT NULL,
  moneda TEXT NOT NULL,
  limite INTEGER NOT NULL CHECK (typeof(limite) = 'integer' AND limite >= 0),
  actualizadoEn INTEGER NOT NULL CHECK (typeof(actualizadoEn) = 'integer')
);
CREATE INDEX IF NOT EXISTS idx_pools_libro ON pools (libroId);
INSERT INTO pools (id, libroId, nombre, moneda, limite, actualizadoEn)
SELECT id, libroId, nombre, moneda, limite, actualizadoEn
FROM tarjetas
WHERE tipo = 'credito' AND limite IS NOT NULL
  AND id NOT IN (SELECT id FROM pools);
CREATE TABLE tarjetas_v6 (
  id TEXT PRIMARY KEY NOT NULL,
  libroId TEXT NOT NULL,
  nombre TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('credito', 'debito')),
  moneda TEXT NOT NULL,
  diaDeCorte INTEGER NOT NULL CHECK (typeof(diaDeCorte) = 'integer' AND diaDeCorte BETWEEN 1 AND 28),
  poolId TEXT,
  diasDeGracia INTEGER CHECK (diasDeGracia IS NULL OR (typeof(diasDeGracia) = 'integer' AND diasDeGracia >= 0)),
  cuentaId TEXT,
  actualizadoEn INTEGER NOT NULL CHECK (typeof(actualizadoEn) = 'integer'),
  CHECK ((tipo = 'credito' AND poolId IS NOT NULL) OR (tipo = 'debito' AND poolId IS NULL))
);
INSERT INTO tarjetas_v6 (id, libroId, nombre, tipo, moneda, diaDeCorte, poolId, diasDeGracia, cuentaId, actualizadoEn)
SELECT id, libroId, nombre, tipo, moneda, diaDeCorte,
  CASE WHEN tipo = 'credito' THEN id ELSE NULL END,
  diasDeGracia, cuentaId, actualizadoEn
FROM tarjetas;
DROP TABLE tarjetas;
ALTER TABLE tarjetas_v6 RENAME TO tarjetas;
CREATE INDEX IF NOT EXISTS idx_tarjetas_libro ON tarjetas (libroId);`;

const GUARDAR_SQL = `INSERT INTO registros (id, libroId, moneda, monto, tipoDeMovimiento, fecha, cuentaId, actualizadoEn, categoria, subcategoria, detalle, comercio)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(id) DO UPDATE SET
  libroId = excluded.libroId,
  moneda = excluded.moneda,
  monto = excluded.monto,
  tipoDeMovimiento = excluded.tipoDeMovimiento,
  fecha = excluded.fecha,
  cuentaId = excluded.cuentaId,
  actualizadoEn = excluded.actualizadoEn,
  categoria = excluded.categoria,
  subcategoria = excluded.subcategoria,
  detalle = excluded.detalle,
  comercio = excluded.comercio
WHERE excluded.actualizadoEn >= registros.actualizadoEn`;

const COLUMNAS_REGISTRO = `id, libroId, moneda, monto, tipoDeMovimiento, fecha, cuentaId, actualizadoEn, categoria, subcategoria, detalle, comercio`;

const POR_LIBRO_SQL = `SELECT ${COLUMNAS_REGISTRO}
FROM registros WHERE libroId = ? ORDER BY actualizadoEn, id`;

const CAMBIOS_DESDE_SQL = `SELECT ${COLUMNAS_REGISTRO}
FROM registros WHERE libroId = ? AND actualizadoEn > ? ORDER BY actualizadoEn, id`;

const ELIMINAR_SQL = `DELETE FROM registros WHERE id = ?`;

const GUARDAR_SERIE_SQL = `INSERT INTO ingresos_recurrentes (id, libroId, cuentaId, monto, moneda, frecuencia, fechaInicio, actualizadoEn)
VALUES (?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(id) DO UPDATE SET
  libroId = excluded.libroId,
  cuentaId = excluded.cuentaId,
  monto = excluded.monto,
  moneda = excluded.moneda,
  frecuencia = excluded.frecuencia,
  fechaInicio = excluded.fechaInicio,
  actualizadoEn = excluded.actualizadoEn
WHERE excluded.actualizadoEn >= ingresos_recurrentes.actualizadoEn`;

const SERIES_POR_LIBRO_SQL = `SELECT id, libroId, cuentaId, monto, moneda, frecuencia, fechaInicio, actualizadoEn
FROM ingresos_recurrentes WHERE libroId = ? ORDER BY fechaInicio, id`;

const ELIMINAR_SERIE_SQL = `DELETE FROM ingresos_recurrentes WHERE id = ?`;

const GUARDAR_CUENTA_SQL = `INSERT INTO cuentas (id, libroId, nombre, moneda, saldoInicial, tasaAnualPorCiento, montoMinimo, actualizadoEn)
VALUES (?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(id) DO UPDATE SET
  libroId = excluded.libroId,
  nombre = excluded.nombre,
  moneda = excluded.moneda,
  saldoInicial = excluded.saldoInicial,
  tasaAnualPorCiento = excluded.tasaAnualPorCiento,
  montoMinimo = excluded.montoMinimo,
  actualizadoEn = excluded.actualizadoEn
WHERE excluded.actualizadoEn >= cuentas.actualizadoEn`;

const CUENTAS_POR_LIBRO_SQL = `SELECT id, libroId, nombre, moneda, saldoInicial, tasaAnualPorCiento, montoMinimo, actualizadoEn
FROM cuentas WHERE libroId = ? ORDER BY nombre, id`;

const ELIMINAR_CUENTA_SQL = `DELETE FROM cuentas WHERE id = ?`;

const GUARDAR_TARJETA_SQL = `INSERT INTO tarjetas (id, libroId, nombre, tipo, moneda, diaDeCorte, poolId, diasDeGracia, cuentaId, actualizadoEn)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(id) DO UPDATE SET
  libroId = excluded.libroId,
  nombre = excluded.nombre,
  tipo = excluded.tipo,
  moneda = excluded.moneda,
  diaDeCorte = excluded.diaDeCorte,
  poolId = excluded.poolId,
  diasDeGracia = excluded.diasDeGracia,
  cuentaId = excluded.cuentaId,
  actualizadoEn = excluded.actualizadoEn
WHERE excluded.actualizadoEn >= tarjetas.actualizadoEn`;

const TARJETAS_POR_LIBRO_SQL = `SELECT id, libroId, nombre, tipo, moneda, diaDeCorte, poolId, diasDeGracia, cuentaId, actualizadoEn
FROM tarjetas WHERE libroId = ? ORDER BY nombre, id`;

const ELIMINAR_TARJETA_SQL = `DELETE FROM tarjetas WHERE id = ?`;

const GUARDAR_POOL_SQL = `INSERT INTO pools (id, libroId, nombre, moneda, limite, actualizadoEn)
VALUES (?, ?, ?, ?, ?, ?)
ON CONFLICT(id) DO UPDATE SET
  libroId = excluded.libroId,
  nombre = excluded.nombre,
  moneda = excluded.moneda,
  limite = excluded.limite,
  actualizadoEn = excluded.actualizadoEn
WHERE excluded.actualizadoEn >= pools.actualizadoEn`;

const POOLS_POR_LIBRO_SQL = `SELECT id, libroId, nombre, moneda, limite, actualizadoEn
FROM pools WHERE libroId = ? ORDER BY nombre, id`;

const ELIMINAR_POOL_SQL = `DELETE FROM pools WHERE id = ?`;

const GUARDAR_CATEGORIA_SQL = `INSERT INTO categorias (id, libroId, nombre, actualizadoEn)
VALUES (?, ?, ?, ?)
ON CONFLICT(id) DO UPDATE SET
  libroId = excluded.libroId,
  nombre = excluded.nombre,
  actualizadoEn = excluded.actualizadoEn
WHERE excluded.actualizadoEn >= categorias.actualizadoEn`;

const CATEGORIAS_POR_LIBRO_SQL = `SELECT id, libroId, nombre, actualizadoEn
FROM categorias WHERE libroId = ? ORDER BY nombre, id`;

const ELIMINAR_CATEGORIA_SQL = `DELETE FROM categorias WHERE id = ?`;

const GUARDAR_SUBCATEGORIA_SQL = `INSERT INTO subcategorias (id, libroId, categoriaId, nombre, actualizadoEn)
VALUES (?, ?, ?, ?, ?)
ON CONFLICT(id) DO UPDATE SET
  libroId = excluded.libroId,
  categoriaId = excluded.categoriaId,
  nombre = excluded.nombre,
  actualizadoEn = excluded.actualizadoEn
WHERE excluded.actualizadoEn >= subcategorias.actualizadoEn`;

const SUBCATEGORIAS_POR_LIBRO_SQL = `SELECT id, libroId, categoriaId, nombre, actualizadoEn
FROM subcategorias WHERE libroId = ? ORDER BY nombre, id`;

const ELIMINAR_SUBCATEGORIA_SQL = `DELETE FROM subcategorias WHERE id = ?`;

function validarEnteroSeguro(campo: string, valor: number): void {
  if (!Number.isSafeInteger(valor)) {
    throw new Error(
      `El campo ${campo} debe ser un entero seguro: el dinero va en minor units enteras por moneda y los timestamps en milisegundos desde epoch.`,
    );
  }
}

function filaARegistro(fila: Fila): Registro {
  const categoria = fila['categoria'] as string | null;
  const subcategoria = fila['subcategoria'] as string | null;
  const detalle = fila['detalle'] as string | null;
  const comercio = fila['comercio'] as string | null;
  return Object.freeze({
    id: fila['id'] as string,
    libroId: fila['libroId'] as string,
    moneda: fila['moneda'] as Currency,
    monto: fila['monto'] as number,
    tipoDeMovimiento: fila['tipoDeMovimiento'] as TipoDeMovimiento,
    fecha: fila['fecha'] as number,
    cuentaId: fila['cuentaId'] as string,
    actualizadoEn: fila['actualizadoEn'] as number,
    ...(categoria !== null ? { categoria } : {}),
    ...(subcategoria !== null ? { subcategoria } : {}),
    ...(detalle !== null ? { detalle } : {}),
    ...(comercio !== null ? { comercio } : {}),
  });
}

function filaASerie(fila: Fila): IngresoRecurrente {
  return Object.freeze({
    id: fila['id'] as string,
    libroId: fila['libroId'] as string,
    cuentaId: fila['cuentaId'] as string,
    monto: fila['monto'] as number,
    moneda: fila['moneda'] as Currency,
    frecuencia: fila['frecuencia'] as Frecuencia,
    fechaInicio: fila['fechaInicio'] as number,
    actualizadoEn: fila['actualizadoEn'] as number,
  });
}

function filaACuenta(fila: Fila): Cuenta {
  const tasa = fila['tasaAnualPorCiento'] as number | null;
  const minimo = fila['montoMinimo'] as number | null;
  return Object.freeze({
    id: fila['id'] as string,
    libroId: fila['libroId'] as string,
    nombre: fila['nombre'] as string,
    moneda: fila['moneda'] as Currency,
    saldoInicial: fila['saldoInicial'] as number,
    ...(tasa !== null ? { tasaAnualPorCiento: tasa } : {}),
    ...(minimo !== null ? { montoMinimo: minimo } : {}),
    actualizadoEn: fila['actualizadoEn'] as number,
  });
}

function filaATarjeta(fila: Fila): Tarjeta {
  return Object.freeze({
    id: fila['id'] as string,
    libroId: fila['libroId'] as string,
    nombre: fila['nombre'] as string,
    tipo: fila['tipo'] as TipoDeTarjeta,
    moneda: fila['moneda'] as Currency,
    diaDeCorte: fila['diaDeCorte'] as number,
    poolId: fila['poolId'] as string | null,
    diasDeGracia: fila['diasDeGracia'] as number | null,
    cuentaId: fila['cuentaId'] as string | null,
    actualizadoEn: fila['actualizadoEn'] as number,
  });
}

function filaAPool(fila: Fila): Pool {
  return Object.freeze({
    id: fila['id'] as string,
    libroId: fila['libroId'] as string,
    nombre: fila['nombre'] as string,
    moneda: fila['moneda'] as Currency,
    limite: fila['limite'] as number,
    actualizadoEn: fila['actualizadoEn'] as number,
  });
}

function filaACategoria(fila: Fila): Categoria {
  return Object.freeze({
    id: fila['id'] as string,
    libroId: fila['libroId'] as string,
    nombre: fila['nombre'] as string,
    actualizadoEn: fila['actualizadoEn'] as number,
  });
}

function filaASubcategoria(fila: Fila): Subcategoria {
  return Object.freeze({
    id: fila['id'] as string,
    libroId: fila['libroId'] as string,
    categoriaId: fila['categoriaId'] as string,
    nombre: fila['nombre'] as string,
    actualizadoEn: fila['actualizadoEn'] as number,
  });
}

export class SqliteLocalStore implements LocalStore {
  private readonly driver: DriverSqlite;

  constructor(driver: DriverSqlite) {
    this.driver = driver;
    this.migrar();
  }

  private tablaExiste(nombre: string): boolean {
    return this.driver.lee(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?",
      [nombre],
    ).length > 0;
  }

  private migrar(): void {
    const filasVersion = this.driver.lee('PRAGMA user_version', []);
    const version = (filasVersion[0]?.['user_version'] as number | undefined) ?? 0;
    if (version === 0 && this.tablaExiste('registros')) {
      this.driver.ejecuta(MIGRACION_V1_A_V2);
      this.driver.ejecuta(MIGRACION_V2_A_V3);
    }
    if (version === 2) {
      this.driver.ejecuta(MIGRACION_V2_A_V3);
    }
    if (version === 5) {
      this.driver.ejecuta(MIGRACION_V5_A_V6);
    }
    this.driver.ejecuta(ESQUEMA);
    if (version < VERSION_ESQUEMA) {
      this.driver.ejecuta(`PRAGMA user_version = ${VERSION_ESQUEMA}`);
    }
  }

  async guardar(registro: Registro): Promise<void> {
    validarEnteroSeguro('monto', registro.monto);
    validarEnteroSeguro('fecha', registro.fecha);
    validarEnteroSeguro('actualizadoEn', registro.actualizadoEn);
    this.driver.escribe(GUARDAR_SQL, [
      registro.id,
      registro.libroId,
      registro.moneda,
      registro.monto,
      registro.tipoDeMovimiento,
      registro.fecha,
      registro.cuentaId,
      registro.actualizadoEn,
      registro.categoria ?? null,
      registro.subcategoria ?? null,
      registro.detalle ?? null,
      registro.comercio ?? null,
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

  async guardarCuenta(cuenta: Cuenta): Promise<void> {
    validarEnteroSeguro('saldoInicial', cuenta.saldoInicial);
    validarEnteroSeguro('actualizadoEn', cuenta.actualizadoEn);
    if (cuenta.montoMinimo !== undefined) {
      validarEnteroSeguro('montoMinimo', cuenta.montoMinimo);
    }
    const tasa = cuenta.tasaAnualPorCiento ?? null;
    this.driver.escribe(GUARDAR_CUENTA_SQL, [
      cuenta.id,
      cuenta.libroId,
      cuenta.nombre,
      cuenta.moneda,
      cuenta.saldoInicial,
      tasa,
      cuenta.montoMinimo ?? null,
      cuenta.actualizadoEn,
    ]);
  }

  async obtenerCuentasPorLibro(libroId: string): Promise<Cuenta[]> {
    return this.driver.lee(CUENTAS_POR_LIBRO_SQL, [libroId]).map(filaACuenta);
  }

  async eliminarCuenta(cuentaId: string): Promise<void> {
    this.driver.escribe(ELIMINAR_CUENTA_SQL, [cuentaId]);
  }

  async guardarTarjeta(tarjeta: Tarjeta): Promise<void> {
    validarEnteroSeguro('actualizadoEn', tarjeta.actualizadoEn);
    if (tarjeta.diasDeGracia !== null) {
      validarEnteroSeguro('diasDeGracia', tarjeta.diasDeGracia);
    }
    this.driver.escribe(GUARDAR_TARJETA_SQL, [
      tarjeta.id,
      tarjeta.libroId,
      tarjeta.nombre,
      tarjeta.tipo,
      tarjeta.moneda,
      tarjeta.diaDeCorte,
      tarjeta.poolId,
      tarjeta.diasDeGracia,
      tarjeta.cuentaId,
      tarjeta.actualizadoEn,
    ]);
  }

  async obtenerTarjetasPorLibro(libroId: string): Promise<Tarjeta[]> {
    return this.driver.lee(TARJETAS_POR_LIBRO_SQL, [libroId]).map(filaATarjeta);
  }

  async eliminarTarjeta(tarjetaId: string): Promise<void> {
    this.driver.escribe(ELIMINAR_TARJETA_SQL, [tarjetaId]);
  }

  async guardarPool(pool: Pool): Promise<void> {
    validarEnteroSeguro('limite', pool.limite);
    validarEnteroSeguro('actualizadoEn', pool.actualizadoEn);
    this.driver.escribe(GUARDAR_POOL_SQL, [
      pool.id,
      pool.libroId,
      pool.nombre,
      pool.moneda,
      pool.limite,
      pool.actualizadoEn,
    ]);
  }

  async obtenerPoolsPorLibro(libroId: string): Promise<Pool[]> {
    return this.driver.lee(POOLS_POR_LIBRO_SQL, [libroId]).map(filaAPool);
  }

  async eliminarPool(poolId: string): Promise<void> {
    this.driver.escribe(ELIMINAR_POOL_SQL, [poolId]);
  }

  async guardarIngresoRecurrente(serie: IngresoRecurrente): Promise<void> {
    validarEnteroSeguro('monto', serie.monto);
    validarEnteroSeguro('fechaInicio', serie.fechaInicio);
    validarEnteroSeguro('actualizadoEn', serie.actualizadoEn);
    this.driver.escribe(GUARDAR_SERIE_SQL, [
      serie.id,
      serie.libroId,
      serie.cuentaId,
      serie.monto,
      serie.moneda,
      serie.frecuencia,
      serie.fechaInicio,
      serie.actualizadoEn,
    ]);
  }

  async obtenerIngresosRecurrentesPorLibro(libroId: string): Promise<IngresoRecurrente[]> {
    return this.driver.lee(SERIES_POR_LIBRO_SQL, [libroId]).map(filaASerie);
  }

  async eliminarIngresoRecurrente(serieId: string): Promise<void> {
    this.driver.escribe(ELIMINAR_SERIE_SQL, [serieId]);
  }

  async guardarCategoria(categoria: Categoria): Promise<void> {
    validarEnteroSeguro('actualizadoEn', categoria.actualizadoEn);
    this.driver.escribe(GUARDAR_CATEGORIA_SQL, [
      categoria.id,
      categoria.libroId,
      categoria.nombre,
      categoria.actualizadoEn,
    ]);
  }

  async obtenerCategoriasPorLibro(libroId: string): Promise<Categoria[]> {
    return this.driver.lee(CATEGORIAS_POR_LIBRO_SQL, [libroId]).map(filaACategoria);
  }

  async eliminarCategoria(categoriaId: string): Promise<void> {
    this.driver.escribe(ELIMINAR_CATEGORIA_SQL, [categoriaId]);
  }

  async guardarSubcategoria(subcategoria: Subcategoria): Promise<void> {
    validarEnteroSeguro('actualizadoEn', subcategoria.actualizadoEn);
    this.driver.escribe(GUARDAR_SUBCATEGORIA_SQL, [
      subcategoria.id,
      subcategoria.libroId,
      subcategoria.categoriaId,
      subcategoria.nombre,
      subcategoria.actualizadoEn,
    ]);
  }

  async obtenerSubcategoriasPorLibro(libroId: string): Promise<Subcategoria[]> {
    return this.driver.lee(SUBCATEGORIAS_POR_LIBRO_SQL, [libroId]).map(filaASubcategoria);
  }

  async eliminarSubcategoria(subcategoriaId: string): Promise<void> {
    this.driver.escribe(ELIMINAR_SUBCATEGORIA_SQL, [subcategoriaId]);
  }
}