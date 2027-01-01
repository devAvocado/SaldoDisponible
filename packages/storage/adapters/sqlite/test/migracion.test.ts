import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { SqliteLocalStore } from '../src/sqlite.ts';
import { driverDe } from '../src/node-driver.ts';

const ESQUEMA_V1 = `CREATE TABLE registros (
  id TEXT PRIMARY KEY NOT NULL,
  libroId TEXT NOT NULL,
  moneda TEXT NOT NULL,
  monto INTEGER NOT NULL CHECK (typeof(monto) = 'integer'),
  actualizadoEn INTEGER NOT NULL
);`;

const ESQUEMA_V2 = `CREATE TABLE registros (
  id TEXT PRIMARY KEY NOT NULL,
  libroId TEXT NOT NULL,
  moneda TEXT NOT NULL,
  monto INTEGER NOT NULL CHECK (typeof(monto) = 'integer'),
  tipoDeMovimiento TEXT NOT NULL DEFAULT 'gasto' CHECK (tipoDeMovimiento IN ('ingreso', 'gasto')),
  fecha INTEGER NOT NULL DEFAULT 0 CHECK (typeof(fecha) = 'integer'),
  cuentaId TEXT NOT NULL DEFAULT '',
  actualizadoEn INTEGER NOT NULL
);`;

const ESQUEMA_V3 = `CREATE TABLE registros (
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
);`;

const ESQUEMA_V4 = `CREATE TABLE registros (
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
CREATE TABLE cuentas (
  id TEXT PRIMARY KEY NOT NULL,
  libroId TEXT NOT NULL,
  nombre TEXT NOT NULL,
  moneda TEXT NOT NULL,
  saldoInicial INTEGER NOT NULL CHECK (typeof(saldoInicial) = 'integer'),
  tasaAnualPorCiento REAL CHECK (tasaAnualPorCiento IS NULL OR tasaAnualPorCiento >= 0),
  montoMinimo INTEGER CHECK (montoMinimo IS NULL OR typeof(montoMinimo) = 'integer'),
  actualizadoEn INTEGER NOT NULL
);
CREATE TABLE ingresos_recurrentes (
  id TEXT PRIMARY KEY NOT NULL,
  libroId TEXT NOT NULL,
  cuentaId TEXT NOT NULL,
  monto INTEGER NOT NULL CHECK (typeof(monto) = 'integer'),
  moneda TEXT NOT NULL,
  frecuencia TEXT NOT NULL CHECK (frecuencia IN ('semanal', 'quincenal', 'mensual')),
  fechaInicio INTEGER NOT NULL CHECK (typeof(fechaInicio) = 'integer'),
  actualizadoEn INTEGER NOT NULL
);
CREATE TABLE categorias (
  id TEXT PRIMARY KEY NOT NULL,
  libroId TEXT NOT NULL,
  nombre TEXT NOT NULL,
  actualizadoEn INTEGER NOT NULL CHECK (typeof(actualizadoEn) = 'integer')
);
CREATE TABLE subcategorias (
  id TEXT PRIMARY KEY NOT NULL,
  libroId TEXT NOT NULL,
  categoriaId TEXT NOT NULL,
  nombre TEXT NOT NULL,
  actualizadoEn INTEGER NOT NULL CHECK (typeof(actualizadoEn) = 'integer')
);`;

function versionDe(baseDatos: DatabaseSync): number {
  return (baseDatos.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
}

function columnasDe(baseDatos: DatabaseSync, tabla: string): string[] {
  return baseDatos
    .prepare(`PRAGMA table_info(${tabla})`)
    .all()
    .map((columna) => (columna as { name: string }).name);
}

test('instalación nueva queda en la versión 6 del esquema', () => {
  const baseDatos = new DatabaseSync(':memory:');
  new SqliteLocalStore(driverDe(baseDatos));
  assert.equal(versionDe(baseDatos), 6);
  const columnas = columnasDe(baseDatos, 'registros');
  assert.ok(columnas.includes('categoria'));
  assert.ok(columnas.includes('subcategoria'));
  assert.ok(columnas.includes('detalle'));
  assert.ok(columnas.includes('comercio'));
  assert.ok(columnasDe(baseDatos, 'categorias').includes('nombre'));
  assert.ok(columnasDe(baseDatos, 'subcategorias').includes('categoriaId'));
  assert.ok(columnasDe(baseDatos, 'pools').includes('limite'));
  assert.ok(columnasDe(baseDatos, 'tarjetas').includes('diaDeCorte'));
  assert.ok(columnasDe(baseDatos, 'tarjetas').includes('poolId'));
});

test('una BD v1 migra a v6 con los defaults de la migración y campos nuevos sin valor inventado', async () => {
  const baseDatos = new DatabaseSync(':memory:');
  baseDatos.exec(ESQUEMA_V1);
  baseDatos
    .prepare('INSERT INTO registros (id, libroId, moneda, monto, actualizadoEn) VALUES (?, ?, ?, ?, ?)')
    .run('viejo', 'personal', 'CRC', 700, 500);
  const store = new SqliteLocalStore(driverDe(baseDatos));
  assert.equal(versionDe(baseDatos), 6);
  const todos = await store.obtenerPorLibro('personal');
  assert.equal(todos.length, 1);
  assert.equal(todos[0]?.monto, 700);
  assert.equal(todos[0]?.tipoDeMovimiento, 'gasto');
  assert.equal(todos[0]?.fecha, 0);
  assert.equal(todos[0]?.cuentaId, '');
  assert.equal('categoria' in (todos[0] as object), false);
  await store.guardar({
    id: 'nuevo',
    libroId: 'personal',
    moneda: 'CRC',
    monto: 1500,
    tipoDeMovimiento: 'gasto',
    fecha: 5_000,
    cuentaId: 'cuenta-1',
    actualizadoEn: 2_000,
    categoria: 'Comestible',
    comercio: 'Soda La Chanchita',
  });
  const tras = await store.obtenerPorLibro('personal');
  assert.equal(tras.length, 2);
  const porId = new Map(tras.map((r) => [r.id, r]));
  assert.equal(porId.get('nuevo')?.categoria, 'Comestible');
  assert.equal(porId.get('nuevo')?.comercio, 'Soda La Chanchita');
  assert.equal('detalle' in (porId.get('nuevo') as object), false);
});

test('una BD v2 migra a v6 solo con las columnas nuevas', async () => {
  const baseDatos = new DatabaseSync(':memory:');
  baseDatos.exec(ESQUEMA_V2);
  baseDatos
    .prepare(
      'INSERT INTO registros (id, libroId, moneda, monto, tipoDeMovimiento, fecha, cuentaId, actualizadoEn) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .run('viejo', 'personal', 'CRC', 700, 'ingreso', 5_000, 'cuenta-1', 500);
  baseDatos.exec('PRAGMA user_version = 2');
  const store = new SqliteLocalStore(driverDe(baseDatos));
  assert.equal(versionDe(baseDatos), 6);
  const todos = await store.obtenerPorLibro('personal');
  assert.equal(todos.length, 1);
  assert.equal(todos[0]?.monto, 700);
  assert.equal('categoria' in (todos[0] as object), false);
});

test('una BD v3 migra a v6 creando las tablas del catálogo y conservando el historial', async () => {
  const baseDatos = new DatabaseSync(':memory:');
  baseDatos.exec(ESQUEMA_V3);
  baseDatos
    .prepare(
      'INSERT INTO registros (id, libroId, moneda, monto, tipoDeMovimiento, fecha, cuentaId, actualizadoEn, categoria) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .run('viejo', 'personal', 'CRC', 700, 'gasto', 5_000, 'cuenta-1', 500, 'Comestible');
  baseDatos.exec('PRAGMA user_version = 3');
  const store = new SqliteLocalStore(driverDe(baseDatos));
  assert.equal(versionDe(baseDatos), 6);
  const todos = await store.obtenerPorLibro('personal');
  assert.equal(todos.length, 1);
  assert.equal(todos[0]?.categoria, 'Comestible');
  await store.guardarCategoria({ id: 'cat-1', libroId: 'personal', nombre: 'Comestible', actualizadoEn: 1_000 });
  assert.equal((await store.obtenerCategoriasPorLibro('personal')).length, 1);
  const tras = await store.obtenerPorLibro('personal');
  assert.equal(tras[0]?.categoria, 'Comestible');
});

test('una BD v4 migra a v6 creando la tabla tarjetas y conservando datos', async () => {
  const baseDatos = new DatabaseSync(':memory:');
  baseDatos.exec(ESQUEMA_V4);
  baseDatos
    .prepare(
      'INSERT INTO registros (id, libroId, moneda, monto, tipoDeMovimiento, fecha, cuentaId, actualizadoEn) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .run('viejo', 'personal', 'CRC', 700, 'gasto', 5_000, 'cuenta-1', 500);
  baseDatos
    .prepare(
      'INSERT INTO cuentas (id, libroId, nombre, moneda, saldoInicial, tasaAnualPorCiento, montoMinimo, actualizadoEn) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .run('cuenta-1', 'personal', 'Banco', 'CRC', 1500, 5, null, 500);
  baseDatos.exec('PRAGMA user_version = 4');
  const store = new SqliteLocalStore(driverDe(baseDatos));
  assert.equal(versionDe(baseDatos), 6);
  const todos = await store.obtenerPorLibro('personal');
  assert.equal(todos.length, 1);
  assert.equal(todos[0]?.monto, 700);
  const cuentas = await store.obtenerCuentasPorLibro('personal');
  assert.equal(cuentas.length, 1);
  assert.equal(cuentas[0]?.saldoInicial, 1500);
  assert.ok(columnasDe(baseDatos, 'tarjetas').includes('diaDeCorte'));
  assert.ok(columnasDe(baseDatos, 'pools').includes('limite'));
  await store.guardarPool({ id: 'pool-1', libroId: 'personal', nombre: 'Línea crédito', moneda: 'CRC', limite: 500_000, actualizadoEn: 1_500 });
  await store.guardarTarjeta({
    id: 'tarjeta-1',
    libroId: 'personal',
    nombre: 'Banco Nacional',
    tipo: 'credito',
    moneda: 'CRC',
    diaDeCorte: 15,
    poolId: 'pool-1',
    diasDeGracia: 10,
    cuentaId: null,
    actualizadoEn: 2_000,
  });
  const tarjetas = await store.obtenerTarjetasPorLibro('personal');
  assert.equal(tarjetas.length, 1);
  assert.equal(tarjetas[0]?.poolId, 'pool-1');
  const pools = await store.obtenerPoolsPorLibro('personal');
  assert.equal(pools[0]?.limite, 500_000);
});

test('una BD v5 migra a v6: cada tarjeta de crédito existente se lleva a un pool solo con su nombre y límite viejo', async () => {
  const baseDatos = new DatabaseSync(':memory:');
  baseDatos.exec(`CREATE TABLE tarjetas (
  id TEXT PRIMARY KEY NOT NULL,
  libroId TEXT NOT NULL,
  nombre TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('credito', 'debito')),
  moneda TEXT NOT NULL,
  diaDeCorte INTEGER NOT NULL CHECK (typeof(diaDeCorte) = 'integer' AND diaDeCorte BETWEEN 1 AND 28),
  limite INTEGER CHECK (limite IS NULL OR (typeof(limite) = 'integer' AND limite >= 0)),
  diasDeGracia INTEGER CHECK (diasDeGracia IS NULL OR (typeof(diasDeGracia) = 'integer' AND diasDeGracia >= 0)),
  cuentaId TEXT,
  actualizadoEn INTEGER NOT NULL CHECK (typeof(actualizadoEn) = 'integer')
);
PRAGMA user_version = 5;`);
  baseDatos
    .prepare(
      'INSERT INTO tarjetas (id, libroId, nombre, tipo, moneda, diaDeCorte, limite, diasDeGracia, cuentaId, actualizadoEn) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .run('tarjeta-credito', 'personal', 'Banco Nacional', 'credito', 'CRC', 15, 500_000, 10, null, 2_000);
  baseDatos
    .prepare(
      'INSERT INTO tarjetas (id, libroId, nombre, tipo, moneda, diaDeCorte, limite, diasDeGracia, cuentaId, actualizadoEn) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .run('tarjeta-debito', 'personal', 'Banco Nacional', 'debito', 'CRC', 15, null, null, 'cuenta-1', 2_000);
  const store = new SqliteLocalStore(driverDe(baseDatos));
  assert.equal(versionDe(baseDatos), 6);
  const pools = await store.obtenerPoolsPorLibro('personal');
  assert.equal(pools.length, 1);
  assert.equal(pools[0]?.id, 'tarjeta-credito');
  assert.equal(pools[0]?.nombre, 'Banco Nacional');
  assert.equal(pools[0]?.limite, 500_000);
  assert.equal(pools[0]?.moneda, 'CRC');
  const tarjetas = await store.obtenerTarjetasPorLibro('personal');
  assert.equal(tarjetas.length, 2);
  const porId = new Map(tarjetas.map((t) => [t.id, t]));
  assert.equal(porId.get('tarjeta-credito')?.poolId, 'tarjeta-credito');
  assert.equal(porId.get('tarjeta-debito')?.poolId, null);
  assert.equal(porId.get('tarjeta-debito')?.cuentaId, 'cuenta-1');
});

test('la tabla tarjetas y la tabla pools tienen exactamente las columnas del allow-list: nunca número de tarjeta ni CVV', () => {
  const baseDatos = new DatabaseSync(':memory:');
  new SqliteLocalStore(driverDe(baseDatos));
  const columnas = columnasDe(baseDatos, 'tarjetas');
  assert.deepEqual(columnas, [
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
  ]);
  const columnasPools = columnasDe(baseDatos, 'pools');
  assert.deepEqual(columnasPools, ['id', 'libroId', 'nombre', 'moneda', 'limite', 'actualizadoEn']);
  for (const prohibido of ['numero', 'numeroTarjeta', 'cvv', 'clave', 'secretos']) {
    assert.ok(!columnas.includes(prohibido), `la columna ${prohibido} no debe existir en tarjetas`);
    assert.ok(!columnasPools.includes(prohibido), `la columna ${prohibido} no debe existir en pools`);
  }
});

test('una BD ya en v6 no re-migra', () => {
  const baseDatos = new DatabaseSync(':memory:');
  const store = new SqliteLocalStore(driverDe(baseDatos));
  assert.equal(versionDe(baseDatos), 6);
  const segundo = new SqliteLocalStore(driverDe(baseDatos));
  assert.equal(versionDe(baseDatos), 6);
  void store;
  void segundo;
});