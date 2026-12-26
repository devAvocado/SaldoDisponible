import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Currency, Frecuencia, TipoDeMovimiento, TipoDeTarjeta } from '@saldo-disponible/domain';
import type { Categoria, Subcategoria } from './catalogo.ts';
import type { Cuenta } from './cuentas.ts';
import type { LocalStore, OnlineAdapter } from './contratos.ts';
import type { IngresoRecurrente } from './ingresos-recurrentes.ts';
import type { Registro, UsuarioId } from './registro.ts';
import type { Tarjeta } from './tarjetas.ts';

function registro(
  id: string,
  libroId: string,
  moneda: Currency,
  monto: number,
  actualizadoEn: number,
  tipoDeMovimiento: TipoDeMovimiento = 'gasto',
  fecha = 1_000,
  cuentaId = 'cuenta-1',
): Registro {
  return Object.freeze({ id, libroId, moneda, monto, tipoDeMovimiento, fecha, cuentaId, actualizadoEn });
}

function serie(
  id: string,
  libroId: string,
  cuentaId: string,
  monto: number,
  moneda: Currency,
  frecuencia: Frecuencia,
  fechaInicio: number,
  actualizadoEn = 1_000,
): IngresoRecurrente {
  return Object.freeze({ id, libroId, cuentaId, monto, moneda, frecuencia, fechaInicio, actualizadoEn });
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

function tarjeta(
  id: string,
  libroId: string,
  nombre: string,
  tipo: TipoDeTarjeta,
  moneda: Currency,
  diaDeCorte: number,
  limite: number | null,
  diasDeGracia: number | null,
  cuentaId: string | null,
  actualizadoEn = 1_000,
): Tarjeta {
  return Object.freeze({ id, libroId, nombre, tipo, moneda, diaDeCorte, limite, diasDeGracia, cuentaId, actualizadoEn });
}

function categoria(id: string, libroId: string, nombre: string, actualizadoEn = 1_000): Categoria {
  return Object.freeze({ id, libroId, nombre, actualizadoEn });
}

function subcategoria(
  id: string,
  libroId: string,
  categoriaId: string,
  nombre: string,
  actualizadoEn = 1_000,
): Subcategoria {
  return Object.freeze({ id, libroId, categoriaId, nombre, actualizadoEn });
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

  test('CRUD de tarjeta: crear, leer por libro y eliminar', async () => {
    const store = obtenerStore();
    const t = tarjeta('tarjeta-1', 'personal', 'Banco Nacional', 'credito', 'CRC', 15, 500_000, 10, null);
    await store.guardarTarjeta(t);
    const porLibro = await store.obtenerTarjetasPorLibro('personal');
    assert.equal(porLibro.length, 1);
    assert.deepEqual(porLibro[0], t);
    await store.eliminarTarjeta('tarjeta-1');
    assert.equal((await store.obtenerTarjetasPorLibro('personal')).length, 0);
  });

  test('tarjeta rechaza no-enteros en límite y gracia (validación del adapter) y negativos (CHECK por columna)', async () => {
    const store = obtenerStore();
    await store.guardarTarjeta(tarjeta('tarjeta-2', 'personal', 'Débito Nómina', 'debito', 'CRC', 1, null, null, 'cuenta-1'));
    await assert.rejects(
      store.guardarTarjeta(tarjeta('tarjeta-3', 'personal', 'Rotas', 'credito', 'CRC', 15, 1.5, 10, null)),
      /entero/,
    );
    await assert.rejects(
      store.guardarTarjeta(tarjeta('tarjeta-4', 'personal', 'Rotas', 'credito', 'CRC', 15, 500_000, 2.5, null)),
      /entero/,
    );
    await assert.rejects(
      store.guardarTarjeta(tarjeta('tarjeta-5', 'personal', 'Rotas', 'credito', 'CRC', 15, -1, 10, null)),
      /CHECK/,
    );
    await assert.rejects(
      store.guardarTarjeta(tarjeta('tarjeta-6', 'personal', 'Rotas', 'credito', 'CRC', 15, 500_000, -5, null)),
      /CHECK/,
    );
    const porLibro = await store.obtenerTarjetasPorLibro('personal');
    assert.equal(porLibro.length, 1);
    assert.equal(porLibro[0]?.id, 'tarjeta-2');
  });

  test('el día de corte queda entre 1 y 28 (CHECK en la columna)', async () => {
    const store = obtenerStore();
    await assert.rejects(
      store.guardarTarjeta(tarjeta('tarjeta-5', 'personal', 'Rotas', 'credito', 'CRC', 0, 500_000, 10, null)),
      /CHECK/,
    );
    await assert.rejects(
      store.guardarTarjeta(tarjeta('tarjeta-6', 'personal', 'Rotas', 'credito', 'CRC', 29, 500_000, 10, null)),
      /CHECK/,
    );
    await assert.rejects(
      store.guardarTarjeta(tarjeta('tarjeta-7', 'personal', 'Rotas', 'credito', 'CRC', 1.5, 500_000, 10, null)),
      /CHECK/,
    );
    assert.equal((await store.obtenerTarjetasPorLibro('personal')).length, 0);
  });

  test('tarjeta con last-write-wins por actualizadoEn y una sola sentencia por guardar', async () => {
    const store = obtenerStore();
    const vieja = tarjeta('tarjeta-8', 'personal', 'Banco', 'credito', 'CRC', 10, 100_000, 5, null, 1_000);
    await store.guardarTarjeta(vieja);
    await store.guardarTarjeta(tarjeta('tarjeta-8', 'personal', 'Banco', 'credito', 'CRC', 20, 200_000, 10, null, 2_000));
    const porLibro = await store.obtenerTarjetasPorLibro('personal');
    assert.equal(porLibro.length, 1);
    assert.equal(porLibro[0]?.diaDeCorte, 20);
    assert.equal(porLibro[0]?.limite, 200_000);
    assert.equal(porLibro[0]?.actualizadoEn, 2_000);
    await store.guardarTarjeta(tarjeta('tarjeta-8', 'personal', 'Banco', 'credito', 'CRC', 5, 50_000, 0, null, 1_500));
    const tras = await store.obtenerTarjetasPorLibro('personal');
    assert.equal(tras[0]?.diaDeCorte, 20);
  });

  test('guardar la misma tarjeta dos veces es idempotente', async () => {
    const store = obtenerStore();
    const t = tarjeta('tarjeta-9', 'personal', 'Débito', 'debito', 'USD', 1, null, null, 'cuenta-1');
    await store.guardarTarjeta(t);
    await store.guardarTarjeta(t);
    const porLibro = await store.obtenerTarjetasPorLibro('personal');
    assert.equal(porLibro.length, 1);
    assert.deepEqual(porLibro[0], t);
  });

  test('moneda y scope de libro por tarjeta: ₡ y $ conviven sin mezclar', async () => {
    const store = obtenerStore();
    await store.guardarTarjeta(tarjeta('tarjeta-10', 'personal', 'Banco', 'credito', 'CRC', 15, 500_000, 10, null));
    await store.guardarTarjeta(tarjeta('tarjeta-11', 'conjunto', 'Chase', 'credito', 'USD', 1, 10_000, 5, null));
    const personal = await store.obtenerTarjetasPorLibro('personal');
    assert.equal(personal.length, 1);
    assert.equal(personal[0]?.moneda, 'CRC');
    assert.equal(personal[0]?.libroId, 'personal');
    const conjunto = await store.obtenerTarjetasPorLibro('conjunto');
    assert.equal(conjunto[0]?.moneda, 'USD');
  });

  test('los campos por tipo viajan con separación estricta: crédito no lleva cuenta y débito no lleva límite', async () => {
    const store = obtenerStore();
    const credito = tarjeta('tarjeta-12', 'personal', 'Crédito', 'credito', 'CRC', 15, 500_000, 10, null);
    const debito = tarjeta('tarjeta-13', 'personal', 'Débito', 'debito', 'CRC', 1, null, null, 'cuenta-1');
    await store.guardarTarjeta(credito);
    await store.guardarTarjeta(debito);
    const porId = new Map((await store.obtenerTarjetasPorLibro('personal')).map((t) => [t.id, t]));
    assert.deepEqual(porId.get('tarjeta-12'), credito);
    assert.equal(porId.get('tarjeta-12')?.cuentaId, null);
    assert.deepEqual(porId.get('tarjeta-13'), debito);
    assert.equal(porId.get('tarjeta-13')?.limite, null);
    assert.equal(porId.get('tarjeta-13')?.diasDeGracia, null);
  });

  test('tipoDeMovimiento, fecha y cuentaId viajan en cada registro', async () => {
    const store = obtenerStore();
    const ingreso = registro('ing1', 'personal', 'CRC', 1500, 1_000, 'ingreso', 5_000, 'cuenta-1');
    await store.guardar(ingreso);
    await store.guardar(registro('gas1', 'personal', 'CRC', 300, 2_000));
    const todos = await store.obtenerPorLibro('personal');
    const porId = new Map(todos.map((r) => [r.id, r]));
    assert.deepEqual(porId.get('ing1'), ingreso);
    assert.equal(porId.get('ing1')?.tipoDeMovimiento, 'ingreso');
    assert.equal(porId.get('ing1')?.fecha, 5_000);
    assert.equal(porId.get('ing1')?.cuentaId, 'cuenta-1');
    assert.equal(porId.get('gas1')?.tipoDeMovimiento, 'gasto');
    const cambios = await store.obtenerCambiosDesde('personal', 0);
    assert.equal(cambios.length, 2);
    const tipos = cambios.map((r) => r.tipoDeMovimiento).sort();
    assert.deepEqual(tipos, ['gasto', 'ingreso']);
  });

  test('los campos de gasto (categoría, subcategoría, detalle, comercio) viajan sin transformación', async () => {
    const store = obtenerStore();
    const gasto: Registro = Object.freeze({
      ...registro('gas-campos', 'personal', 'CRC', 1500, 1_000),
      categoria: 'Comestible',
      subcategoria: 'Café',
      detalle: 'Dos cafés y un sándwich',
      comercio: 'Soda La Chanchita',
    });
    await store.guardar(gasto);
    const todos = await store.obtenerPorLibro('personal');
    const porId = new Map(todos.map((r) => [r.id, r]));
    assert.deepEqual(porId.get('gas-campos'), gasto);
    const cambios = await store.obtenerCambiosDesde('personal', 0);
    assert.deepEqual(cambios.find((r) => r.id === 'gas-campos'), gasto);
  });

  test('un registro sin los campos nuevos (ingreso) sigue funcionando', async () => {
    const store = obtenerStore();
    const ingreso: Registro = Object.freeze({
      ...registro('ing-sin-campos', 'personal', 'USD', 250, 2_000, 'ingreso'),
    });
    await store.guardar(ingreso);
    const todos = await store.obtenerPorLibro('personal');
    const porId = new Map(todos.map((r) => [r.id, r]));
    assert.deepEqual(porId.get('ing-sin-campos'), ingreso);
    assert.equal('categoria' in (porId.get('ing-sin-campos') as Registro), false);
    assert.equal('comercio' in (porId.get('ing-sin-campos') as Registro), false);
  });

  test('CRUD de ingreso recurrente: crear, leer por libro y eliminar', async () => {
    const store = obtenerStore();
    const s = serie('serie-1', 'personal', 'cuenta-1', 5000, 'CRC', 'quincenal', 20_000);
    await store.guardarIngresoRecurrente(s);
    const porLibro = await store.obtenerIngresosRecurrentesPorLibro('personal');
    assert.equal(porLibro.length, 1);
    assert.deepEqual(porLibro[0], s);
    await store.guardarIngresoRecurrente(serie('serie-2', 'conjunto', 'cuenta-2', 250, 'USD', 'mensual', 30_000));
    assert.equal((await store.obtenerIngresosRecurrentesPorLibro('personal')).length, 1);
    await store.eliminarIngresoRecurrente('serie-1');
    assert.equal((await store.obtenerIngresosRecurrentesPorLibro('personal')).length, 0);
    assert.equal((await store.obtenerIngresosRecurrentesPorLibro('conjunto')).length, 1);
  });

  test('serie con enteros en monto y fechaInicio (CHECK por columna) y LWW en una sola sentencia', async () => {
    const store = obtenerStore();
    await assert.rejects(
      store.guardarIngresoRecurrente(serie('serie-3', 'personal', 'cuenta-1', 1.5, 'CRC', 'mensual', 20_000)),
      /entero/,
    );
    await assert.rejects(
      store.guardarIngresoRecurrente(serie('serie-3', 'personal', 'cuenta-1', 5000, 'CRC', 'mensual', 20_000.5)),
      /entero/,
    );
    assert.equal((await store.obtenerIngresosRecurrentesPorLibro('personal')).length, 0);
    const vieja = serie('serie-4', 'personal', 'cuenta-1', 100, 'CRC', 'semanal', 10_000, 1_000);
    await store.guardarIngresoRecurrente(vieja);
    await store.guardarIngresoRecurrente(serie('serie-4', 'personal', 'cuenta-1', 200, 'CRC', 'semanal', 10_000, 2_000));
    const porLibro = await store.obtenerIngresosRecurrentesPorLibro('personal');
    assert.equal(porLibro.length, 1);
    assert.equal(porLibro[0]?.monto, 200);
    assert.equal(porLibro[0]?.actualizadoEn, 2_000);
    await store.guardarIngresoRecurrente(serie('serie-4', 'personal', 'cuenta-1', 50, 'CRC', 'semanal', 10_000, 1_500));
    const tras = await store.obtenerIngresosRecurrentesPorLibro('personal');
    assert.equal(tras[0]?.monto, 200);
  });

  test('CRUD de categoría: crear, leer por libro y eliminar', async () => {
    const store = obtenerStore();
    const cat = categoria('cat-1', 'personal', 'Comestible');
    await store.guardarCategoria(cat);
    const porLibro = await store.obtenerCategoriasPorLibro('personal');
    assert.equal(porLibro.length, 1);
    assert.deepEqual(porLibro[0], cat);
    await store.guardarCategoria(categoria('cat-2', 'conjunto', 'Transporte'));
    assert.equal((await store.obtenerCategoriasPorLibro('personal')).length, 1);
    await store.eliminarCategoria('cat-1');
    assert.equal((await store.obtenerCategoriasPorLibro('personal')).length, 0);
    assert.equal((await store.obtenerCategoriasPorLibro('conjunto')).length, 1);
  });

  test('categoría con last-write-wins por actualizadoEn y una sola sentencia por guardar', async () => {
    const store = obtenerStore();
    await store.guardarCategoria(categoria('cat-3', 'personal', 'Comestible', 1_000));
    await store.guardarCategoria(categoria('cat-3', 'personal', 'Alimentos', 2_000));
    const porLibro = await store.obtenerCategoriasPorLibro('personal');
    assert.equal(porLibro.length, 1);
    assert.equal(porLibro[0]?.nombre, 'Alimentos');
    assert.equal(porLibro[0]?.actualizadoEn, 2_000);
    await store.guardarCategoria(categoria('cat-3', 'personal', 'Comestible', 1_500));
    const tras = await store.obtenerCategoriasPorLibro('personal');
    assert.equal(tras[0]?.nombre, 'Alimentos');
  });

  test('CRUD de subcategoría: crear, leer por libro y eliminar', async () => {
    const store = obtenerStore();
    await store.guardarCategoria(categoria('cat-1', 'personal', 'Comestible'));
    const sub = subcategoria('sub-1', 'personal', 'cat-1', 'Café');
    await store.guardarSubcategoria(sub);
    const porLibro = await store.obtenerSubcategoriasPorLibro('personal');
    assert.equal(porLibro.length, 1);
    assert.deepEqual(porLibro[0], sub);
    await store.guardarSubcategoria(subcategoria('sub-2', 'conjunto', 'cat-9', 'Bus'));
    assert.equal((await store.obtenerSubcategoriasPorLibro('personal')).length, 1);
    await store.eliminarSubcategoria('sub-1');
    assert.equal((await store.obtenerSubcategoriasPorLibro('personal')).length, 0);
    assert.equal((await store.obtenerSubcategoriasPorLibro('conjunto')).length, 1);
  });

  test('subcategoría con last-write-wins por actualizadoEn', async () => {
    const store = obtenerStore();
    await store.guardarSubcategoria(subcategoria('sub-3', 'personal', 'cat-1', 'Café', 1_000));
    await store.guardarSubcategoria(subcategoria('sub-3', 'personal', 'cat-1', 'Desayuno', 2_000));
    const porLibro = await store.obtenerSubcategoriasPorLibro('personal');
    assert.equal(porLibro.length, 1);
    assert.equal(porLibro[0]?.nombre, 'Desayuno');
    await store.guardarSubcategoria(subcategoria('sub-3', 'personal', 'cat-1', 'Café', 1_500));
    const tras = await store.obtenerSubcategoriasPorLibro('personal');
    assert.equal(tras[0]?.nombre, 'Desayuno');
  });

  test('eliminar una categoría no toca el historial: el gasto conserva su etiqueta de texto', async () => {
    const store = obtenerStore();
    const gasto: Registro = Object.freeze({
      ...registro('gas-cat', 'personal', 'CRC', 1500, 1_000),
      categoria: 'Comestible',
      subcategoria: 'Café',
    });
    await store.guardar(gasto);
    await store.guardarCategoria(categoria('cat-1', 'personal', 'Comestible'));
    await store.guardarSubcategoria(subcategoria('sub-1', 'personal', 'cat-1', 'Café'));
    await store.eliminarCategoria('cat-1');
    await store.eliminarSubcategoria('sub-1');
    const todos = await store.obtenerPorLibro('personal');
    assert.deepEqual(todos[0], gasto);
    assert.equal((await store.obtenerCategoriasPorLibro('personal')).length, 0);
    assert.equal((await store.obtenerSubcategoriasPorLibro('personal')).length, 0);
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

  test('tipoDeMovimiento, fecha y cuentaId viajan en push y pull', async () => {
    const adapter = obtenerAdapter(null);
    await adapter.conectar(null);
    const lote = [
      registro('ing1', 'pareja', 'CRC', 1500, 1_000, 'ingreso', 5_000, 'cuenta-1'),
      registro('gas1', 'pareja', 'CRC', 300, 2_000),
    ];
    await adapter.push(lote);
    const pullados = await adapter.pull('pareja', 0);
    const porId = new Map(pullados.map((r) => [r.id, r]));
    assert.deepEqual(porId.get('ing1'), lote[0]);
    assert.equal(porId.get('ing1')?.tipoDeMovimiento, 'ingreso');
    assert.equal(porId.get('ing1')?.fecha, 5_000);
    assert.equal(porId.get('ing1')?.cuentaId, 'cuenta-1');
    assert.equal(porId.get('gas1')?.tipoDeMovimiento, 'gasto');
    await adapter.desconectar();
  });

  test('los campos de gasto viajan en push y pull sin transformación', async () => {
    const adapter = obtenerAdapter(null);
    await adapter.conectar(null);
    const gasto: Registro = Object.freeze({
      ...registro('gas-campos', 'pareja', 'CRC', 1500, 1_000),
      categoria: 'Comestible',
      subcategoria: 'Café',
      detalle: 'Dos cafés y un sándwich',
      comercio: 'Soda La Chanchita',
    });
    await adapter.push([gasto]);
    const pullados = await adapter.pull('pareja', 0);
    assert.deepEqual(pullados.find((r) => r.id === 'gas-campos'), gasto);
    await adapter.desconectar();
  });
}