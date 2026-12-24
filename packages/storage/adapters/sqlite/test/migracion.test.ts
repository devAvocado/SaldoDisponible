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

function versionDe(baseDatos: DatabaseSync): number {
  return (baseDatos.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
}

function columnasDe(baseDatos: DatabaseSync, tabla: string): string[] {
  return baseDatos
    .prepare(`PRAGMA table_info(${tabla})`)
    .all()
    .map((columna) => (columna as { name: string }).name);
}

test('instalación nueva queda en la versión 4 del esquema', () => {
  const baseDatos = new DatabaseSync(':memory:');
  new SqliteLocalStore(driverDe(baseDatos));
  assert.equal(versionDe(baseDatos), 4);
  const columnas = columnasDe(baseDatos, 'registros');
  assert.ok(columnas.includes('categoria'));
  assert.ok(columnas.includes('subcategoria'));
  assert.ok(columnas.includes('detalle'));
  assert.ok(columnas.includes('comercio'));
  assert.ok(columnasDe(baseDatos, 'categorias').includes('nombre'));
  assert.ok(columnasDe(baseDatos, 'subcategorias').includes('categoriaId'));
});

test('una BD v1 migra a v4 con los defaults de la migración y campos nuevos sin valor inventado', async () => {
  const baseDatos = new DatabaseSync(':memory:');
  baseDatos.exec(ESQUEMA_V1);
  baseDatos
    .prepare('INSERT INTO registros (id, libroId, moneda, monto, actualizadoEn) VALUES (?, ?, ?, ?, ?)')
    .run('viejo', 'personal', 'CRC', 700, 500);
  const store = new SqliteLocalStore(driverDe(baseDatos));
  assert.equal(versionDe(baseDatos), 4);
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

test('una BD v2 migra a v4 solo con las columnas nuevas', async () => {
  const baseDatos = new DatabaseSync(':memory:');
  baseDatos.exec(ESQUEMA_V2);
  baseDatos
    .prepare(
      'INSERT INTO registros (id, libroId, moneda, monto, tipoDeMovimiento, fecha, cuentaId, actualizadoEn) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .run('viejo', 'personal', 'CRC', 700, 'ingreso', 5_000, 'cuenta-1', 500);
  baseDatos.exec('PRAGMA user_version = 2');
  const store = new SqliteLocalStore(driverDe(baseDatos));
  assert.equal(versionDe(baseDatos), 4);
  const todos = await store.obtenerPorLibro('personal');
  assert.equal(todos.length, 1);
  assert.equal(todos[0]?.monto, 700);
  assert.equal('categoria' in (todos[0] as object), false);
});

test('una BD v3 migra a v4 creando las tablas del catálogo y conservando el historial', async () => {
  const baseDatos = new DatabaseSync(':memory:');
  baseDatos.exec(ESQUEMA_V3);
  baseDatos
    .prepare(
      'INSERT INTO registros (id, libroId, moneda, monto, tipoDeMovimiento, fecha, cuentaId, actualizadoEn, categoria) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .run('viejo', 'personal', 'CRC', 700, 'gasto', 5_000, 'cuenta-1', 500, 'Comestible');
  baseDatos.exec('PRAGMA user_version = 3');
  const store = new SqliteLocalStore(driverDe(baseDatos));
  assert.equal(versionDe(baseDatos), 4);
  const todos = await store.obtenerPorLibro('personal');
  assert.equal(todos.length, 1);
  assert.equal(todos[0]?.categoria, 'Comestible');
  await store.guardarCategoria({ id: 'cat-1', libroId: 'personal', nombre: 'Comestible', actualizadoEn: 1_000 });
  assert.equal((await store.obtenerCategoriasPorLibro('personal')).length, 1);
  const tras = await store.obtenerPorLibro('personal');
  assert.equal(tras[0]?.categoria, 'Comestible');
});

test('una BD ya en v4 no re-migra', () => {
  const baseDatos = new DatabaseSync(':memory:');
  const store = new SqliteLocalStore(driverDe(baseDatos));
  assert.equal(versionDe(baseDatos), 4);
  const segundo = new SqliteLocalStore(driverDe(baseDatos));
  assert.equal(versionDe(baseDatos), 4);
  void store;
  void segundo;
});