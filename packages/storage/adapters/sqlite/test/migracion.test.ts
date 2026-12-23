import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { SqliteLocalStore } from '../src/sqlite.ts';
import { driverDe } from './driver-node.ts';

const ESQUEMA_V1 = `CREATE TABLE registros (
  id TEXT PRIMARY KEY NOT NULL,
  libroId TEXT NOT NULL,
  moneda TEXT NOT NULL,
  monto INTEGER NOT NULL CHECK (typeof(monto) = 'integer'),
  actualizadoEn INTEGER NOT NULL
);`;

function versionDe(baseDatos: DatabaseSync): number {
  return (baseDatos.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
}

test('instalación nueva queda en la versión 2 del esquema', () => {
  const baseDatos = new DatabaseSync(':memory:');
  new SqliteLocalStore(driverDe(baseDatos));
  assert.equal(versionDe(baseDatos), 2);
});

test('una BD v1 migra a v2 con los defaults de la migración', async () => {
  const baseDatos = new DatabaseSync(':memory:');
  baseDatos.exec(ESQUEMA_V1);
  baseDatos
    .prepare('INSERT INTO registros (id, libroId, moneda, monto, actualizadoEn) VALUES (?, ?, ?, ?, ?)')
    .run('viejo', 'personal', 'CRC', 700, 500);
  const store = new SqliteLocalStore(driverDe(baseDatos));
  assert.equal(versionDe(baseDatos), 2);
  const todos = await store.obtenerPorLibro('personal');
  assert.equal(todos.length, 1);
  assert.equal(todos[0]?.monto, 700);
  assert.equal(todos[0]?.tipoDeMovimiento, 'gasto');
  assert.equal(todos[0]?.fecha, 0);
  assert.equal(todos[0]?.cuentaId, '');
  await store.guardar({
    id: 'nuevo',
    libroId: 'personal',
    moneda: 'CRC',
    monto: 1500,
    tipoDeMovimiento: 'ingreso',
    fecha: 5_000,
    cuentaId: 'cuenta-1',
    actualizadoEn: 2_000,
  });
  const tras = await store.obtenerPorLibro('personal');
  assert.equal(tras.length, 2);
});

test('una BD ya en v2 no re-migra', () => {
  const baseDatos = new DatabaseSync(':memory:');
  const store = new SqliteLocalStore(driverDe(baseDatos));
  assert.equal(versionDe(baseDatos), 2);
  const segundo = new SqliteLocalStore(driverDe(baseDatos));
  assert.equal(versionDe(baseDatos), 2);
  void store;
  void segundo;
});