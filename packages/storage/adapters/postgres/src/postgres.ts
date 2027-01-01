import type { Currency, Frecuencia, TipoDeMovimiento, TipoDeTarjeta } from '@saldo-disponible/domain';
import type {
  Categoria,
  Cuenta,
  IngresoRecurrente,
  OnlineAdapter,
  Pool,
  Registro,
  ResultadoPush,
  Subcategoria,
  Tarjeta,
  UsuarioId,
} from '@saldo-disponible/storage';
import type { DriverPostgres, Fila, Parametro } from './driver.ts';

const VERSION_ESQUEMA = 2;

const ESQUEMA = `CREATE TABLE IF NOT EXISTS sd_esquema (
  version INTEGER PRIMARY KEY NOT NULL
);
CREATE TABLE IF NOT EXISTS registros (
  id TEXT PRIMARY KEY NOT NULL,
  "libroId" TEXT NOT NULL,
  moneda TEXT NOT NULL CHECK (moneda IN ('CRC', 'USD')),
  monto BIGINT NOT NULL,
  "tipoDeMovimiento" TEXT NOT NULL CHECK ("tipoDeMovimiento" IN ('ingreso', 'gasto')),
  fecha BIGINT NOT NULL,
  "cuentaId" TEXT NOT NULL,
  "actualizadoEn" BIGINT NOT NULL,
  categoria TEXT,
  subcategoria TEXT,
  detalle TEXT,
  comercio TEXT,
  user_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_registros_libro_usuario ON registros ("libroId", user_id);
CREATE TABLE IF NOT EXISTS cuentas (
  id TEXT PRIMARY KEY NOT NULL,
  "libroId" TEXT NOT NULL,
  nombre TEXT NOT NULL,
  moneda TEXT NOT NULL CHECK (moneda IN ('CRC', 'USD')),
  "saldoInicial" BIGINT NOT NULL,
  "tasaAnualPorCiento" NUMERIC(6,2) CHECK ("tasaAnualPorCiento" IS NULL OR "tasaAnualPorCiento" >= 0),
  "montoMinimo" BIGINT,
  "actualizadoEn" BIGINT NOT NULL,
  user_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_cuentas_libro ON cuentas ("libroId");
CREATE TABLE IF NOT EXISTS ingresos_recurrentes (
  id TEXT PRIMARY KEY NOT NULL,
  "libroId" TEXT NOT NULL,
  "cuentaId" TEXT NOT NULL,
  monto BIGINT NOT NULL,
  moneda TEXT NOT NULL CHECK (moneda IN ('CRC', 'USD')),
  frecuencia TEXT NOT NULL CHECK (frecuencia IN ('semanal', 'quincenal', 'mensual')),
  "fechaInicio" BIGINT NOT NULL,
  "actualizadoEn" BIGINT NOT NULL,
  user_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_ingresos_recurrentes_libro ON ingresos_recurrentes ("libroId");
CREATE TABLE IF NOT EXISTS categorias (
  id TEXT PRIMARY KEY NOT NULL,
  "libroId" TEXT NOT NULL,
  nombre TEXT NOT NULL,
  "actualizadoEn" BIGINT NOT NULL,
  user_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_categorias_libro ON categorias ("libroId");
CREATE TABLE IF NOT EXISTS subcategorias (
  id TEXT PRIMARY KEY NOT NULL,
  "libroId" TEXT NOT NULL,
  "categoriaId" TEXT NOT NULL,
  nombre TEXT NOT NULL,
  "actualizadoEn" BIGINT NOT NULL,
  user_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_subcategorias_libro ON subcategorias ("libroId");
CREATE TABLE IF NOT EXISTS pools (
  id TEXT PRIMARY KEY NOT NULL,
  "libroId" TEXT NOT NULL,
  nombre TEXT NOT NULL,
  moneda TEXT NOT NULL CHECK (moneda IN ('CRC', 'USD')),
  limite BIGINT NOT NULL CHECK (limite >= 0),
  "actualizadoEn" BIGINT NOT NULL,
  user_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_pools_libro ON pools ("libroId");
CREATE TABLE IF NOT EXISTS tarjetas (
  id TEXT PRIMARY KEY NOT NULL,
  "libroId" TEXT NOT NULL,
  nombre TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('credito', 'debito')),
  moneda TEXT NOT NULL CHECK (moneda IN ('CRC', 'USD')),
  "diaDeCorte" INTEGER NOT NULL CHECK ("diaDeCorte" BETWEEN 1 AND 28),
  "poolId" TEXT,
  "diasDeGracia" BIGINT CHECK ("diasDeGracia" IS NULL OR "diasDeGracia" >= 0),
  "cuentaId" TEXT,
  "actualizadoEn" BIGINT NOT NULL,
  user_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_tarjetas_libro ON tarjetas ("libroId");`;

const INSERTAR_VERSION_SQL = `INSERT INTO sd_esquema (version) VALUES (${VERSION_ESQUEMA}) ON CONFLICT DO NOTHING`;

const MIGRACION_V1_A_V2 = `ALTER TABLE tarjetas ADD COLUMN IF NOT EXISTS "poolId" TEXT;
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'tarjetas' AND column_name = 'limite'
  ) THEN
    INSERT INTO pools (id, "libroId", nombre, moneda, limite, "actualizadoEn", user_id)
    SELECT id, "libroId", nombre, moneda, limite, "actualizadoEn", user_id
    FROM tarjetas
    WHERE tipo = 'credito' AND limite IS NOT NULL
      AND id NOT IN (SELECT id FROM pools);
    UPDATE tarjetas SET "poolId" = id
    WHERE tipo = 'credito' AND "poolId" IS NULL;
    ALTER TABLE tarjetas DROP COLUMN IF EXISTS limite;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'tarjetas'::regclass AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%poolId%'
  ) THEN
    ALTER TABLE tarjetas ADD CONSTRAINT tarjetas_tipo_pool_check
      CHECK ((tipo = 'credito' AND "poolId" IS NOT NULL) OR (tipo = 'debito' AND "poolId" IS NULL));
  END IF;
END
$$;`;

function construirUpsert(tabla: string, columnas: readonly string[]): string {
  const insertar = columnas.map((_, indice) => `$${indice + 1}`).join(', ');
  const actualizar = columnas
    .slice(1)
    .map((columna) => `  "${columna}" = excluded."${columna}"`)
    .join(',\n');
  return `INSERT INTO ${tabla} (${columnas.map((columna) => `"${columna}"`).join(', ')})\nVALUES (${insertar})\nON CONFLICT (id) DO UPDATE SET\n${actualizar}\nWHERE excluded."actualizadoEn" >= ${tabla}."actualizadoEn"\nRETURNING id`;
}

const COLUMNAS_REGISTRO = `id, "libroId", moneda, monto, "tipoDeMovimiento", fecha, "cuentaId", "actualizadoEn", categoria, subcategoria, detalle, comercio`;

const GUARDAR_REGISTRO_SQL = construirUpsert('registros', [
  'id',
  'libroId',
  'moneda',
  'monto',
  'tipoDeMovimiento',
  'fecha',
  'cuentaId',
  'actualizadoEn',
  'categoria',
  'subcategoria',
  'detalle',
  'comercio',
  'user_id',
]);

const PULL_REGISTROS_SQL = `SELECT ${COLUMNAS_REGISTRO}
FROM registros
WHERE "libroId" = $1 AND ($2::text IS NULL OR user_id = $2) AND "actualizadoEn" > $3
ORDER BY "actualizadoEn", id`;

const POR_LIBRO_REGISTROS_SQL = `SELECT ${COLUMNAS_REGISTRO}
FROM registros
WHERE "libroId" = $1 AND ($2::text IS NULL OR user_id = $2)
ORDER BY "actualizadoEn", id`;

const ULTIMO_CAMBIO_SQL = `SELECT MAX("actualizadoEn") AS "ultimoCambioEn"
FROM registros
WHERE "libroId" = $1 AND ($2::text IS NULL OR user_id = $2)`;

const ELIMINAR_REGISTRO_SQL = `DELETE FROM registros WHERE id = $1 AND ($2::text IS NULL OR user_id = $2)`;
const COLUMNAS_CUENTA = `id, "libroId", nombre, moneda, "saldoInicial", "tasaAnualPorCiento", "montoMinimo", "actualizadoEn"`;

const POR_LIBRO_CUENTA_SQL = `SELECT ${COLUMNAS_CUENTA}
FROM cuentas
WHERE "libroId" = $1 AND ($2::text IS NULL OR user_id = $2)
ORDER BY nombre, id`;

const ELIMINAR_CUENTA_SQL = `DELETE FROM cuentas WHERE id = $1 AND ($2::text IS NULL OR user_id = $2)`;

const COLUMNAS_SERIE = `id, "libroId", "cuentaId", monto, moneda, frecuencia, "fechaInicio", "actualizadoEn"`;

const POR_LIBRO_SERIE_SQL = `SELECT ${COLUMNAS_SERIE}
FROM ingresos_recurrentes
WHERE "libroId" = $1 AND ($2::text IS NULL OR user_id = $2)
ORDER BY "fechaInicio", id`;

const ELIMINAR_SERIE_SQL = `DELETE FROM ingresos_recurrentes WHERE id = $1 AND ($2::text IS NULL OR user_id = $2)`;

const COLUMNAS_CATEGORIA = `id, "libroId", nombre, "actualizadoEn"`;

const POR_LIBRO_CATEGORIA_SQL = `SELECT ${COLUMNAS_CATEGORIA}
FROM categorias
WHERE "libroId" = $1 AND ($2::text IS NULL OR user_id = $2)
ORDER BY nombre, id`;

const ELIMINAR_CATEGORIA_SQL = `DELETE FROM categorias WHERE id = $1 AND ($2::text IS NULL OR user_id = $2)`;

const COLUMNAS_SUBCATEGORIA = `id, "libroId", "categoriaId", nombre, "actualizadoEn"`;

const POR_LIBRO_SUBCATEGORIA_SQL = `SELECT ${COLUMNAS_SUBCATEGORIA}
FROM subcategorias
WHERE "libroId" = $1 AND ($2::text IS NULL OR user_id = $2)
ORDER BY nombre, id`;

const ELIMINAR_SUBCATEGORIA_SQL = `DELETE FROM subcategorias WHERE id = $1 AND ($2::text IS NULL OR user_id = $2)`;

const COLUMNAS_TARJETA = `id, "libroId", nombre, tipo, moneda, "diaDeCorte", "poolId", "diasDeGracia", "cuentaId", "actualizadoEn"`;

const POR_LIBRO_TARJETA_SQL = `SELECT ${COLUMNAS_TARJETA}
FROM tarjetas
WHERE "libroId" = $1 AND ($2::text IS NULL OR user_id = $2)
ORDER BY nombre, id`;

const ELIMINAR_TARJETA_SQL = `DELETE FROM tarjetas WHERE id = $1 AND ($2::text IS NULL OR user_id = $2)`;

const COLUMNAS_POOL = `id, "libroId", nombre, moneda, limite, "actualizadoEn"`;

const POR_LIBRO_POOL_SQL = `SELECT ${COLUMNAS_POOL}
FROM pools
WHERE "libroId" = $1 AND ($2::text IS NULL OR user_id = $2)
ORDER BY nombre, id`;

const ELIMINAR_POOL_SQL = `DELETE FROM pools WHERE id = $1 AND ($2::text IS NULL OR user_id = $2)`;

const GUARDAR_CUENTA_SQL = construirUpsert('cuentas', [
  'id',
  'libroId',
  'nombre',
  'moneda',
  'saldoInicial',
  'tasaAnualPorCiento',
  'montoMinimo',
  'actualizadoEn',
  'user_id',
]);

const GUARDAR_SERIE_SQL = construirUpsert('ingresos_recurrentes', [
  'id',
  'libroId',
  'cuentaId',
  'monto',
  'moneda',
  'frecuencia',
  'fechaInicio',
  'actualizadoEn',
  'user_id',
]);

const GUARDAR_CATEGORIA_SQL = construirUpsert('categorias', [
  'id',
  'libroId',
  'nombre',
  'actualizadoEn',
  'user_id',
]);

const GUARDAR_SUBCATEGORIA_SQL = construirUpsert('subcategorias', [
  'id',
  'libroId',
  'categoriaId',
  'nombre',
  'actualizadoEn',
  'user_id',
]);

const GUARDAR_TARJETA_SQL = construirUpsert('tarjetas', [
  'id',
  'libroId',
  'nombre',
  'tipo',
  'moneda',
  'diaDeCorte',
  'poolId',
  'diasDeGracia',
  'cuentaId',
  'actualizadoEn',
  'user_id',
]);

const GUARDAR_POOL_SQL = construirUpsert('pools', [
  'id',
  'libroId',
  'nombre',
  'moneda',
  'limite',
  'actualizadoEn',
  'user_id',
]);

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

export class PostgresOnlineAdapter implements OnlineAdapter {
  private readonly driver: DriverPostgres;
  private usuarioId: UsuarioId = null;

  constructor(driver: DriverPostgres) {
    this.driver = driver;
  }

  async conectar(usuarioId: UsuarioId): Promise<void> {
    this.usuarioId = usuarioId;
    await this.driver.ejecuta(ESQUEMA);
    await this.driver.ejecuta(MIGRACION_V1_A_V2);
    await this.driver.ejecuta(INSERTAR_VERSION_SQL);
  }

  async desconectar(): Promise<void> {
    await this.driver.cierra();
  }

  async ultimoCambioEn(libroId: string): Promise<number | null> {
    const filas = await this.driver.lee(ULTIMO_CAMBIO_SQL, [libroId, this.usuarioId]);
    const valor = filas[0]?.['ultimoCambioEn'] as number | null | undefined;
    return valor ?? null;
  }

  async pull(libroId: string, desdeTimestamp: number): Promise<Registro[]> {
    const filas = await this.driver.lee(PULL_REGISTROS_SQL, [libroId, this.usuarioId, desdeTimestamp]);
    return filas.map(filaARegistro);
  }

  async push(registros: readonly Registro[]): Promise<ResultadoPush[]> {
    const resultados: ResultadoPush[] = [];
    for (const registro of registros) {
      validarEnteroSeguro('monto', registro.monto);
      validarEnteroSeguro('fecha', registro.fecha);
      validarEnteroSeguro('actualizadoEn', registro.actualizadoEn);
      const filas = await this.driver.escribe(GUARDAR_REGISTRO_SQL, [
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
        this.usuarioId,
      ]);
      resultados.push(Object.freeze({ registroId: registro.id, aplicado: filas.length > 0 }));
    }
    return resultados;
  }

  async guardar(registro: Registro): Promise<void> {
    validarEnteroSeguro('monto', registro.monto);
    validarEnteroSeguro('fecha', registro.fecha);
    validarEnteroSeguro('actualizadoEn', registro.actualizadoEn);
    await this.driver.escribe(GUARDAR_REGISTRO_SQL, [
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
      this.usuarioId,
    ]);
  }

  async eliminar(registroId: string): Promise<void> {
    await this.driver.escribe(ELIMINAR_REGISTRO_SQL, [registroId, this.usuarioId]);
  }

  async obtenerPorLibro(libroId: string): Promise<Registro[]> {
    const filas = await this.driver.lee(POR_LIBRO_REGISTROS_SQL, [libroId, this.usuarioId]);
    return filas.map(filaARegistro);
  }

  async guardarCuenta(cuenta: Cuenta): Promise<void> {
    validarEnteroSeguro('saldoInicial', cuenta.saldoInicial);
    validarEnteroSeguro('actualizadoEn', cuenta.actualizadoEn);
    if (cuenta.montoMinimo !== undefined) {
      validarEnteroSeguro('montoMinimo', cuenta.montoMinimo);
    }
    const tasa = cuenta.tasaAnualPorCiento ?? null;
    await this.driver.escribe(GUARDAR_CUENTA_SQL, [
      cuenta.id,
      cuenta.libroId,
      cuenta.nombre,
      cuenta.moneda,
      cuenta.saldoInicial,
      tasa,
      cuenta.montoMinimo ?? null,
      cuenta.actualizadoEn,
      this.usuarioId,
    ]);
  }

  async obtenerCuentasPorLibro(libroId: string): Promise<Cuenta[]> {
    const filas = await this.driver.lee(POR_LIBRO_CUENTA_SQL, [libroId, this.usuarioId]);
    return filas.map(filaACuenta);
  }

  async eliminarCuenta(cuentaId: string): Promise<void> {
    await this.driver.escribe(ELIMINAR_CUENTA_SQL, [cuentaId, this.usuarioId]);
  }

  async guardarTarjeta(tarjeta: Tarjeta): Promise<void> {
    validarEnteroSeguro('actualizadoEn', tarjeta.actualizadoEn);
    if (tarjeta.diasDeGracia !== null) {
      validarEnteroSeguro('diasDeGracia', tarjeta.diasDeGracia);
    }
    await this.driver.escribe(GUARDAR_TARJETA_SQL, [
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
      this.usuarioId,
    ]);
  }

  async obtenerTarjetasPorLibro(libroId: string): Promise<Tarjeta[]> {
    const filas = await this.driver.lee(POR_LIBRO_TARJETA_SQL, [libroId, this.usuarioId]);
    return filas.map(filaATarjeta);
  }

  async eliminarTarjeta(tarjetaId: string): Promise<void> {
    await this.driver.escribe(ELIMINAR_TARJETA_SQL, [tarjetaId, this.usuarioId]);
  }

  async guardarPool(pool: Pool): Promise<void> {
    validarEnteroSeguro('limite', pool.limite);
    validarEnteroSeguro('actualizadoEn', pool.actualizadoEn);
    await this.driver.escribe(GUARDAR_POOL_SQL, [
      pool.id,
      pool.libroId,
      pool.nombre,
      pool.moneda,
      pool.limite,
      pool.actualizadoEn,
      this.usuarioId,
    ]);
  }

  async obtenerPoolsPorLibro(libroId: string): Promise<Pool[]> {
    const filas = await this.driver.lee(POR_LIBRO_POOL_SQL, [libroId, this.usuarioId]);
    return filas.map(filaAPool);
  }

  async eliminarPool(poolId: string): Promise<void> {
    await this.driver.escribe(ELIMINAR_POOL_SQL, [poolId, this.usuarioId]);
  }

  async guardarIngresoRecurrente(serie: IngresoRecurrente): Promise<void> {
    validarEnteroSeguro('monto', serie.monto);
    validarEnteroSeguro('fechaInicio', serie.fechaInicio);
    validarEnteroSeguro('actualizadoEn', serie.actualizadoEn);
    await this.driver.escribe(GUARDAR_SERIE_SQL, [
      serie.id,
      serie.libroId,
      serie.cuentaId,
      serie.monto,
      serie.moneda,
      serie.frecuencia,
      serie.fechaInicio,
      serie.actualizadoEn,
      this.usuarioId,
    ]);
  }

  async obtenerIngresosRecurrentesPorLibro(libroId: string): Promise<IngresoRecurrente[]> {
    const filas = await this.driver.lee(POR_LIBRO_SERIE_SQL, [libroId, this.usuarioId]);
    return filas.map(filaASerie);
  }

  async eliminarIngresoRecurrente(serieId: string): Promise<void> {
    await this.driver.escribe(ELIMINAR_SERIE_SQL, [serieId, this.usuarioId]);
  }

  async guardarCategoria(categoria: Categoria): Promise<void> {
    validarEnteroSeguro('actualizadoEn', categoria.actualizadoEn);
    await this.driver.escribe(GUARDAR_CATEGORIA_SQL, [
      categoria.id,
      categoria.libroId,
      categoria.nombre,
      categoria.actualizadoEn,
      this.usuarioId,
    ]);
  }

  async obtenerCategoriasPorLibro(libroId: string): Promise<Categoria[]> {
    const filas = await this.driver.lee(POR_LIBRO_CATEGORIA_SQL, [libroId, this.usuarioId]);
    return filas.map(filaACategoria);
  }

  async eliminarCategoria(categoriaId: string): Promise<void> {
    await this.driver.escribe(ELIMINAR_CATEGORIA_SQL, [categoriaId, this.usuarioId]);
  }

  async guardarSubcategoria(subcategoria: Subcategoria): Promise<void> {
    validarEnteroSeguro('actualizadoEn', subcategoria.actualizadoEn);
    await this.driver.escribe(GUARDAR_SUBCATEGORIA_SQL, [
      subcategoria.id,
      subcategoria.libroId,
      subcategoria.categoriaId,
      subcategoria.nombre,
      subcategoria.actualizadoEn,
      this.usuarioId,
    ]);
  }

  async obtenerSubcategoriasPorLibro(libroId: string): Promise<Subcategoria[]> {
    const filas = await this.driver.lee(POR_LIBRO_SUBCATEGORIA_SQL, [libroId, this.usuarioId]);
    return filas.map(filaASubcategoria);
  }

  async eliminarSubcategoria(subcategoriaId: string): Promise<void> {
    await this.driver.escribe(ELIMINAR_SUBCATEGORIA_SQL, [subcategoriaId, this.usuarioId]);
  }
}
