import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Currency } from '@saldo-disponible/domain';
import type { Cuenta } from './cuentas.ts';
import type { LocalStore, OnlineAdapter } from './contratos.ts';
import type { Registro, UsuarioId } from './registro.ts';

function registro(id: string, libroId: string, moneda: Currency, monto: number, actualizadoEn: number): Registro {
  return Object.freeze({ id, libroId, moneda, monto, actualizadoEn });
}

function cuenta(
  id: string,
  libroId: string,
  nombre: string,
  moneda: Currency,
  saldoInicial: number,
  tasaAnualPorCiento?: number,
  montoMinimo?: number,
  actualizadoEn = 1_000,
): Cuenta {
  return Object.freeze({
    id,
    libroId,
    nombre,
    moneda,
    saldoInicial,
    ...(tasaAnualPorCiento !== undefined ? { tasaAnualPorCiento } : {}),
    ...(montoMinimo !== undefined ? { montoMinimo } : {}),
    actualizadoEn,
  });
}

export function conformidadLocalStore(obtenerStore: () => LocalStore): void {
  test('dinero entero en minor units por moneda (₡ colones, $ centavos)', async () => {
    const store = obtenerStore();
    await store.guardar(registro('colones', 'personal', 'CRC', 1500, 100));
    await store.guardar(registro('centavos', 'personal', 'USD', 199, 100));
    await store.guardar(registro('grande', 'personal', 'CRC', 4_500_000_000_000, 100));
    const todos = await store.obtenerPorLibro('personal');
    const porId = new Map(todos.map((r) => [r.id, r]));
    assert.equal(porId.get('colones')?.monto, 1500);
    assert.equal(porId.get('centavos')?.monto, 199);
    assert.equal(porId.get('grande')?.monto, 4_500_000_000_000);
  });

  test('currency en cada registro', async () => {
    const store = obtenerStore();
    await store.guardar(registro('a', 'personal', 'CRC', 100, 1));
    await store.guardar(registro('b', 'conjunto', 'USD', 250, 1));
    const porLibro = await store.obtenerPorLibro('conjunto');
    assert.equal(porLibro.length, 1);
    assert.equal(porLibro[0]?.moneda, 'USD');
    assert.equal(porLibro[0]?.libroId, 'conjunto');
  });

  test('book_id (scope) en cada registro', async () => {
    const store = obtenerStore();
    await store.guardar(registro('p1', 'personal', 'CRC', 500, 1));
    await store.guardar(registro('c1', 'conjunto', 'CRC', 700, 1));
    const personal = await store.obtenerPorLibro('personal');
    assert.equal(personal.length, 1);
    assert.equal(personal[0]?.id, 'p1');
  });

  test('updated_at por registro para last-write-wins', async () => {
    const store = obtenerStore();
    await store.guardar(registro('r1', 'personal', 'CRC', 100, 1_000));
    await store.guardar(registro('r1', 'personal', 'CRC', 200, 2_000));
    const todos = await store.obtenerPorLibro('personal');
    assert.equal(todos.length, 1);
    assert.equal(todos[0]?.actualizadoEn, 2_000);
    assert.equal(todos[0]?.monto, 200);
  });

  test('pull desde timestamp trae solo registros con updated_at mayor', async () => {
    const store = obtenerStore();
    await store.guardar(registro('r0', 'personal', 'CRC', 10, 1_000));
    await store.guardar(registro('r1', 'personal', 'CRC', 20, 1_000));
    await store.guardar(registro('r2', 'personal', 'CRC', 30, 2_000));
    await store.guardar(registro('r3', 'conjunto', 'USD', 40, 3_000));
    const cambios = await store.obtenerCambiosDesde('personal', 1_000);
    assert.deepEqual(cambios.map((r) => r.id), ['r2']);
  });

  test('guardar es idempotente por registro y sin transacciones multi-registro', async () => {
    const store = obtenerStore();
    const r1 = registro('r1', 'personal', 'CRC', 100, 1_000);
    await store.guardar(r1);
    await store.guardar(r1);
    const personal = await store.obtenerPorLibro('personal');
    assert.equal(personal.length, 1);
    assert.deepEqual(personal[0], r1);
    await store.guardar(registro('r2', 'conjunto', 'USD', 250, 1_000));
    await assert.rejects(
      store.guardar(registro('r3', 'conjunto', 'CRC', 1.5, 1_000)),
      /entero/,
    );
    const conjunto = await store.obtenerPorLibro('conjunto');
    assert.equal(conjunto.length, 1);
    assert.equal(conjunto[0]?.id, 'r2');
  });

  test('persistencia pura: lecturas no mutan y los datos se devuelven sin transformaciones', async () => {
    const store = obtenerStore();
    const r = registro('r1', 'personal', 'USD', 99, 5_000);
    await store.guardar(r);
    const primera = await store.obtenerPorLibro('personal');
    const segunda = await store.obtenerPorLibro('personal');
    assert.deepEqual(primera, segunda);
    assert.deepEqual(primera[0], r);
    await store.eliminar('r1');
    assert.equal((await store.obtenerPorLibro('personal')).length, 0);
  });

  test('CRUD de cuenta: crear, leer por libro y eliminar', async () => {
    const store = obtenerStore();
    const c = cuenta('cuenta-1', 'personal', 'Banco', 'CRC', 1500, 5, 10_000);
    await store.guardarCuenta(c);
    const porLibro = await store.obtenerCuentasPorLibro('personal');
    assert.equal(porLibro.length, 1);
    assert.deepEqual(porLibro[0], c);
    await store.eliminarCuenta('cuenta-1');
    assert.equal((await store.obtenerCuentasPorLibro('personal')).length, 0);
  });

  test('cuenta con enteros en saldo inicial y monto mínimo (CHECK por columna)', async () => {
    const store = obtenerStore();
    await store.guardarCuenta(cuenta('cuenta-2', 'personal', 'Efectivo', 'USD', 199));
    await assert.rejects(
      store.guardarCuenta(cuenta('cuenta-3', 'personal', 'Rotas', 'CRC', 1.5)),
      /entero/,
    );
    await assert.rejects(
      store.guardarCuenta(cuenta('cuenta-4', 'personal', 'Rotas', 'CRC', 100, undefined, 2.5)),
      /entero/,
    );
    const porLibro = await store.obtenerCuentasPorLibro('personal');
    assert.equal(porLibro.length, 1);
    assert.equal(porLibro[0]?.id, 'cuenta-2');
  });

  test('moneda y scope de libro por cuenta', async () => {
    const store = obtenerStore();
    await store.guardarCuenta(cuenta('cuenta-5', 'personal', 'Banco', 'CRC', 500));
    await store.guardarCuenta(cuenta('cuenta-6', 'conjunto', 'Juntos', 'USD', 250));
    const personal = await store.obtenerCuentasPorLibro('personal');
    assert.equal(personal.length, 1);
    assert.equal(personal[0]?.moneda, 'CRC');
    assert.equal(personal[0]?.libroId, 'personal');
    const conjunto = await store.obtenerCuentasPorLibro('conjunto');
    assert.equal(conjunto[0]?.moneda, 'USD');
  });

  test('cuenta con last-write-wins por actualizadoEn y una sola sentencia por guardar', async () => {
    const store = obtenerStore();
    const vieja = cuenta('cuenta-7', 'personal', 'Banco', 'CRC', 100, 3, undefined, 1_000);
    await store.guardarCuenta(vieja);
    await store.guardarCuenta(cuenta('cuenta-7', 'personal', 'Banco', 'CRC', 200, 5, undefined, 2_000));
    const porLibro = await store.obtenerCuentasPorLibro('personal');
    assert.equal(porLibro.length, 1);
    assert.equal(porLibro[0]?.saldoInicial, 200);
    assert.equal(porLibro[0]?.actualizadoEn, 2_000);
    await store.guardarCuenta(cuenta('cuenta-7', 'personal', 'Banco', 'CRC', 50, undefined, undefined, 1_500));
    const tras = await store.obtenerCuentasPorLibro('personal');
    assert.equal(tras[0]?.saldoInicial, 200);
  });
}

export function conformidadOnlineAdapter(obtenerAdapter: (usuarioId: UsuarioId) => OnlineAdapter): void {
  test('conectar sin autenticarse (usuarioId null) es el caso normal', async () => {
    const adapter = obtenerAdapter(null);
    await adapter.conectar(null);
    await adapter.desconectar();
  });

  test('pull desde timestamp trae solo registros con updated_at mayor', async () => {
    const adapter = obtenerAdapter(null);
    await adapter.conectar(null);
    await adapter.push([registro('r1', 'pareja', 'CRC', 100, 1_000), registro('r2', 'pareja', 'CRC', 200, 2_000)]);
    const desde = await adapter.pull('pareja', 1_000);
    assert.deepEqual(desde.map((r) => r.id), ['r2']);
    const todo = await adapter.pull('pareja', 0);
    assert.equal(todo.length, 2);
    await adapter.desconectar();
  });

  test('push idempotente por registro', async () => {
    const adapter = obtenerAdapter(null);
    await adapter.conectar(null);
    const lote = [registro('r1', 'pareja', 'USD', 250, 1_000), registro('r2', 'pareja', 'CRC', 300, 1_000)];
    const primero = await adapter.push(lote);
    const segundo = await adapter.push(lote);
    assert.deepEqual(segundo, primero);
    const pulled = await adapter.pull('pareja', 0);
    assert.equal(pulled.length, 2);
    await adapter.desconectar();
  });

  test('ultimoCambioEn refleja el máximo de los updated_at del libro', async () => {
    const adapter = obtenerAdapter(null);
    await adapter.conectar(null);
    await adapter.push([registro('r1', 'pareja', 'CRC', 100, 1_500), registro('r2', 'pareja', 'CRC', 200, 3_000)]);
    assert.equal(await adapter.ultimoCambioEn('pareja'), 3_000);
    await adapter.desconectar();
  });
}