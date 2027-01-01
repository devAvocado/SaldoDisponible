import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Currency, Frecuencia, TipoDeMovimiento, TipoDeTarjeta } from '@saldo-disponible/domain';
import type {
  Categoria,
  Cuenta,
  IngresoRecurrente,
  Pool,
  Registro,
  Subcategoria,
  Tarjeta,
  UsuarioId,
} from '@saldo-disponible/storage';
import { conformidadOnlineAdapter } from '@saldo-disponible/storage/conformance-tests';
import { PostgresOnlineAdapter } from '../src/postgres.ts';
import type { DriverPostgres, Fila, Parametro } from '../src/driver.ts';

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

function pool(
  id: string,
  libroId: string,
  nombre: string,
  moneda: Currency,
  limite: number,
  actualizadoEn = 1_000,
): Pool {
  return Object.freeze({ id, libroId, nombre, moneda, limite, actualizadoEn });
}

function tarjeta(
  id: string,
  libroId: string,
  nombre: string,
  tipo: TipoDeTarjeta,
  moneda: Currency,
  diaDeCorte: number,
  poolId: string | null,
  diasDeGracia: number | null,
  cuentaId: string | null,
  actualizadoEn = 1_000,
): Tarjeta {
  return Object.freeze({ id, libroId, nombre, tipo, moneda, diaDeCorte, poolId, diasDeGracia, cuentaId, actualizadoEn });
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

interface LlamadaDriver {
  readonly metodo: 'ejecuta' | 'escribe' | 'lee' | 'cierra';
  readonly sql: string;
  readonly parametros: readonly Parametro[];
}

interface EstadoFalso {
  readonly tablas: Map<string, Map<string, Fila>>;
  ddl: string;
  readonly llamadas: LlamadaDriver[];
}

const estado: EstadoFalso = { tablas: new Map(), ddl: '', llamadas: [] };

const COLUMNAS_DE: Record<string, readonly string[]> = {
  registros: [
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
  ],
  cuentas: ['id', 'libroId', 'nombre', 'moneda', 'saldoInicial', 'tasaAnualPorCiento', 'montoMinimo', 'actualizadoEn', 'user_id'],
  ingresos_recurrentes: [
    'id',
    'libroId',
    'cuentaId',
    'monto',
    'moneda',
    'frecuencia',
    'fechaInicio',
    'actualizadoEn',
    'user_id',
  ],
  categorias: ['id', 'libroId', 'nombre', 'actualizadoEn', 'user_id'],
  subcategorias: ['id', 'libroId', 'categoriaId', 'nombre', 'actualizadoEn', 'user_id'],
  pools: ['id', 'libroId', 'nombre', 'moneda', 'limite', 'actualizadoEn', 'user_id'],
  tarjetas: [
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
  ],
};

function tablaDe(nombre: string): Map<string, Fila> {
  let tabla = estado.tablas.get(nombre);
  if (tabla === undefined) {
    tabla = new Map();
    estado.tablas.set(nombre, tabla);
  }
  return tabla;
}

function validarChecks(tabla: string, fila: Fila): void {
  const errorDe = (mensaje: string): Error =>
    new Error(`new row for relation "${tabla}" violates check constraint "${tabla}_check": ${mensaje}`);
  if (tabla === 'registros' || tabla === 'cuentas' || tabla === 'ingresos_recurrentes' || tabla === 'pools' || tabla === 'tarjetas') {
    const moneda = fila['moneda'];
    if (moneda !== 'CRC' && moneda !== 'USD') {
      throw errorDe('moneda fuera de CRC/USD');
    }
  }
  if (tabla === 'registros' && fila['tipoDeMovimiento'] !== 'ingreso' && fila['tipoDeMovimiento'] !== 'gasto') {
    throw errorDe('tipoDeMovimiento inválido');
  }
  if (tabla === 'cuentas' && fila['tasaAnualPorCiento'] !== null && (fila['tasaAnualPorCiento'] as number) < 0) {
    throw errorDe('tasaAnualPorCiento negativa');
  }
  if (tabla === 'ingresos_recurrentes' && fila['frecuencia'] !== 'semanal' && fila['frecuencia'] !== 'quincenal' && fila['frecuencia'] !== 'mensual') {
    throw errorDe('frecuencia inválida');
  }
  if (tabla === 'pools') {
    const limite = fila['limite'] as number;
    if (limite < 0) {
      throw errorDe('limite negativo');
    }
  }
  if (tabla === 'tarjetas') {
    if (fila['tipo'] !== 'credito' && fila['tipo'] !== 'debito') {
      throw errorDe('tipo de tarjeta inválido');
    }
    const corte = fila['diaDeCorte'] as number;
    if (corte < 1 || corte > 28) {
      throw errorDe('diaDeCorte fuera de 1-28');
    }
    const poolId = fila['poolId'];
    if ((fila['tipo'] === 'credito') !== (poolId !== null)) {
      throw errorDe('tipo de tarjeta no liga el pool que le corresponde');
    }
    const gracia = fila['diasDeGracia'];
    if (gracia !== null && (gracia as number) < 0) {
      throw errorDe('diasDeGracia negativos');
    }
  }
}

function upsert(nombre: string, parametros: readonly Parametro[]): readonly Fila[] {
  const columnas = COLUMNAS_DE[nombre];
  if (columnas === undefined) {
    throw new Error(`El driver falso no conoce la tabla ${nombre}`);
  }
  const fila: Fila = {};
  for (let indice = 0; indice < columnas.length; indice += 1) {
    fila[columnas[indice] ?? ''] = parametros[indice] ?? null;
  }
  const id = fila['id'] as string;
  const existente = tablaDe(nombre).get(id);
  if (existente !== undefined && (fila['actualizadoEn'] as number) < (existente['actualizadoEn'] as number)) {
    return [];
  }
  validarChecks(nombre, fila);
  tablaDe(nombre).set(id, fila);
  return [{ id }];
}

function eliminar(nombre: string, parametros: readonly Parametro[]): readonly Fila[] {
  const id = parametros[0] as string;
  const usuarioId = parametros[1];
  const fila = tablaDe(nombre).get(id);
  if (fila !== undefined && (usuarioId === null || fila['user_id'] === usuarioId)) {
    tablaDe(nombre).delete(id);
  }
  return [];
}

function filtrar(nombre: string, libroId: Parametro, usuarioId: Parametro): Fila[] {
  return [...tablaDe(nombre).values()].filter(
    (fila) => fila['libroId'] === libroId && (usuarioId === null || fila['user_id'] === usuarioId),
  );
}

function ordenar(filas: readonly Fila[], campo: string): Fila[] {
  const copia = [...filas];
  copia.sort((a, b) => {
    const izquierda = a[campo];
    const derecha = b[campo];
    if (typeof izquierda === 'number' && typeof derecha === 'number' && izquierda !== derecha) {
      return izquierda - derecha;
    }
    if (typeof izquierda === 'string' && typeof derecha === 'string' && izquierda !== derecha) {
      return izquierda.localeCompare(derecha);
    }
    return String(a['id']).localeCompare(String(b['id']));
  });
  return copia;
}

class DriverFalso implements DriverPostgres {
  async ejecuta(sql: string): Promise<void> {
    estado.llamadas.push({ metodo: 'ejecuta', sql, parametros: [] });
    if (sql.includes('CREATE TABLE')) {
      estado.ddl = sql;
    }
  }

  async escribe(sql: string, parametros: readonly Parametro[]): Promise<readonly Fila[]> {
    estado.llamadas.push({ metodo: 'escribe', sql, parametros: [...parametros] });
    if (sql.startsWith('INSERT INTO ')) {
      const fin = sql.indexOf(' ', 'INSERT INTO '.length);
      return upsert(sql.slice('INSERT INTO '.length, fin), parametros);
    }
    if (sql.startsWith('DELETE FROM ')) {
      const fin = sql.indexOf(' ', 'DELETE FROM '.length);
      return eliminar(sql.slice('DELETE FROM '.length, fin), parametros);
    }
    throw new Error(`El driver falso no reconoce el SQL: ${sql}`);
  }

  async lee(sql: string, parametros: readonly Parametro[]): Promise<readonly Fila[]> {
    estado.llamadas.push({ metodo: 'lee', sql, parametros: [...parametros] });
    if (sql.includes('MAX("actualizadoEn")')) {
      const filas = filtrar('registros', parametros[0], parametros[1]);
      const maximo = filas.length === 0 ? null : Math.max(...filas.map((fila) => fila['actualizadoEn'] as number));
      return [{ ultimoCambioEn: maximo }];
    }
    if (sql.includes('FROM registros')) {
      const filas = filtrar('registros', parametros[0], parametros[1]);
      const relevantes = sql.includes('"actualizadoEn" > $3')
        ? filas.filter((fila) => (fila['actualizadoEn'] as number) > (parametros[2] as number))
        : filas;
      return ordenar(relevantes, 'actualizadoEn');
    }
    if (sql.includes('FROM cuentas')) {
      return ordenar(filtrar('cuentas', parametros[0], parametros[1]), 'nombre');
    }
    if (sql.includes('FROM ingresos_recurrentes')) {
      return ordenar(filtrar('ingresos_recurrentes', parametros[0], parametros[1]), 'fechaInicio');
    }
    if (sql.includes('FROM categorias')) {
      return ordenar(filtrar('categorias', parametros[0], parametros[1]), 'nombre');
    }
    if (sql.includes('FROM subcategorias')) {
      return ordenar(filtrar('subcategorias', parametros[0], parametros[1]), 'nombre');
    }
    if (sql.includes('FROM tarjetas')) {
      return ordenar(filtrar('tarjetas', parametros[0], parametros[1]), 'nombre');
    }
    if (sql.includes('FROM pools')) {
      return ordenar(filtrar('pools', parametros[0], parametros[1]), 'nombre');
    }
    throw new Error(`El driver falso no reconoce el SQL: ${sql}`);
  }

  async cierra(): Promise<void> {
    estado.llamadas.push({ metodo: 'cierra', sql: '', parametros: [] });
  }
}

conformidadOnlineAdapter((usuarioId) => new PostgresOnlineAdapter(new DriverFalso()));

function columnasDeTablaEn(ddl: string, tabla: string): string[] {
  const marca = `CREATE TABLE IF NOT EXISTS ${tabla} (`;
  const inicio = ddl.indexOf(marca);
  assert.ok(inicio !== -1, `el DDL debe crear la tabla ${tabla}`);
  const cierre = ddl.indexOf('\n);', inicio);
  assert.ok(cierre !== -1, `el DDL debe cerrar la definición de la tabla ${tabla}`);
  const cuerpo = ddl.slice(inicio + marca.length, cierre);
  return cuerpo
    .split('\n')
    .map((linea) => (linea.trim().split(/\s+/)[0] ?? '').replaceAll('"', ''))
    .filter((nombre) => nombre !== '');
}

test('la tabla tarjetas del DDL tiene exactamente las columnas del allow-list: nunca número de tarjeta ni CVV', async () => {
  const adapter = new PostgresOnlineAdapter(new DriverFalso());
  await adapter.conectar(null);
  const columnas = columnasDeTablaEn(estado.ddl, 'tarjetas');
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
    'user_id',
  ]);
  for (const prohibido of ['numero', 'numeroTarjeta', 'cvv', 'clave', 'secretos', 'limite']) {
    assert.ok(!columnas.includes(prohibido), `la columna ${prohibido} no debe existir en tarjetas`);
  }
  const columnasPools = columnasDeTablaEn(estado.ddl, 'pools');
  assert.deepEqual(columnasPools, [
    'id',
    'libroId',
    'nombre',
    'moneda',
    'limite',
    'actualizadoEn',
    'user_id',
  ]);
  for (const prohibido of ['numero', 'numeroTarjeta', 'cvv', 'clave', 'secretos']) {
    assert.ok(!columnasPools.includes(prohibido), `la columna ${prohibido} no debe existir en pools`);
  }
  await adapter.desconectar();
});

test('los parámetros de dinero, tasa y timestamps viajan como números hacia el driver', async () => {
  const adapter = new PostgresOnlineAdapter(new DriverFalso());
  await adapter.conectar(null);
  await adapter.guardarCuenta(cuenta('unit-cuenta', 'unit-libro', 'Banco', 'CRC', 1_500, 5, 10_000));
  const escrituraCuenta = estado.llamadas.findLast(
    (llamada) => llamada.metodo === 'escribe' && llamada.sql.startsWith('INSERT INTO cuentas'),
  );
  assert.ok(escrituraCuenta !== undefined);
  assert.equal(escrituraCuenta.parametros[4], 1_500);
  assert.equal(escrituraCuenta.parametros[5], 5);
  assert.equal(escrituraCuenta.parametros[6], 10_000);
  for (const indice of [4, 5, 6]) {
    assert.equal(typeof escrituraCuenta.parametros[indice], 'number');
  }
  await adapter.guardar(registro('unit-gasto', 'unit-libro', 'USD', 250, 2_000, 'gasto', 5_000, 'unit-cuenta'));
  const escrituraRegistro = estado.llamadas.findLast(
    (llamada) => llamada.metodo === 'escribe' && llamada.sql.startsWith('INSERT INTO registros'),
  );
  assert.ok(escrituraRegistro !== undefined);
  assert.equal(escrituraRegistro.parametros[3], 250);
  assert.equal(escrituraRegistro.parametros[7], 2_000);
  assert.equal(escrituraRegistro.parametros[8], null);
  assert.equal(typeof escrituraRegistro.parametros[3], 'number');
  await adapter.desconectar();
});

test('user_id viaja como último parámetro del upsert y como $2 de las lecturas acotadas', async () => {
  const adapter = new PostgresOnlineAdapter(new DriverFalso());
  await adapter.conectar('usuario-unit');
  await adapter.guardar(registro('unit-acotado', 'unit-libro-acotado', 'CRC', 100, 1_000));
  const escritura = estado.llamadas.findLast(
    (llamada) => llamada.metodo === 'escribe' && llamada.sql.startsWith('INSERT INTO registros'),
  );
  assert.ok(escritura !== undefined);
  assert.equal(escritura.parametros.at(-1), 'usuario-unit');
  assert.ok(escritura.sql.includes('ON CONFLICT (id) DO UPDATE SET'));
  assert.ok(escritura.sql.includes('WHERE excluded."actualizadoEn" >= registros."actualizadoEn"'));
  assert.ok(escritura.sql.endsWith('RETURNING id'));
  await adapter.obtenerPorLibro('unit-libro-acotado');
  const lectura = estado.llamadas.findLast((llamada) => llamada.metodo === 'lee' && llamada.sql.includes('FROM registros'));
  assert.ok(lectura !== undefined);
  assert.ok(lectura.sql.includes('($2::text IS NULL OR user_id = $2)'));
  assert.deepEqual(lectura.parametros, ['unit-libro-acotado', 'usuario-unit']);
  await adapter.desconectar();
});

test('el guard LWW re-aplica con timestamps iguales y no aplica escritura más vieja', async () => {
  const adapter = new PostgresOnlineAdapter(new DriverFalso());
  await adapter.conectar(null);
  const primero = await adapter.push([registro('unit-lww', 'unit-libro-lww', 'CRC', 200, 2_000)]);
  assert.equal(primero[0]?.aplicado, true);
  const igual = await adapter.push([registro('unit-lww', 'unit-libro-lww', 'CRC', 300, 2_000)]);
  assert.equal(igual[0]?.aplicado, true);
  const viejo = await adapter.push([registro('unit-lww', 'unit-libro-lww', 'CRC', 99_000, 1_000)]);
  assert.equal(viejo[0]?.aplicado, false);
  const pullados = await adapter.pull('unit-libro-lww', 0);
  assert.equal(pullados.length, 1);
  assert.equal(pullados[0]?.monto, 300);
  assert.equal(pullados[0]?.actualizadoEn, 2_000);
  await adapter.guardar(registro('unit-lww-directa', 'unit-libro-lww', 'CRC', 400, 500));
  await adapter.guardar(registro('unit-lww-directa', 'unit-libro-lww', 'CRC', 500, 3_000));
  const directa = await adapter.obtenerPorLibro('unit-libro-lww');
  assert.equal(directa.find((r) => r.id === 'unit-lww-directa')?.monto, 500);
  await adapter.desconectar();
});

test('los no-enteros se rechazan en el adapter antes de tocar la DB', async () => {
  const adapter = new PostgresOnlineAdapter(new DriverFalso());
  await adapter.conectar(null);
  const antes = estado.llamadas.length;
  await assert.rejects(adapter.guardar(registro('unit-roto', 'unit-libro-roto', 'CRC', 1.5, 1_000)), /entero/);
  await assert.rejects(adapter.guardarCuenta(cuenta('unit-roto', 'unit-libro-roto', 'Rotas', 'CRC', 1.5)), /entero/);
  await assert.rejects(adapter.guardarPool(pool('unit-roto', 'unit-libro-roto', 'Rotas', 'CRC', 1.5)), /entero/);
  await assert.rejects(
    adapter.guardarIngresoRecurrente(serie('unit-roto', 'unit-libro-roto', 'cuenta-1', 1.5, 'CRC', 'mensual', 20_000)),
    /entero/,
  );
  assert.equal(estado.llamadas.length, antes);
  assert.equal((await adapter.obtenerPorLibro('unit-libro-roto')).length, 0);
  await adapter.desconectar();
});

test('los CHECKs del esquema se lanzan como errores de la DB con forma PG', async () => {
  const adapter = new PostgresOnlineAdapter(new DriverFalso());
  await adapter.conectar(null);
  await assert.rejects(
    adapter.guardarTarjeta(tarjeta('unit-corte-cero', 'unit-libro-check', 'Rotas', 'credito', 'CRC', 0, 'unit-pool-check', 10, null)),
    /check constraint/i,
  );
  await assert.rejects(
    adapter.guardarTarjeta(tarjeta('unit-corte-29', 'unit-libro-check', 'Rotas', 'credito', 'CRC', 29, 'unit-pool-check', 10, null)),
    /check constraint/i,
  );
  await assert.rejects(
    adapter.guardarTarjeta(tarjeta('unit-corte-menos', 'unit-libro-check', 'Rotas', 'credito', 'CRC', -1, 'unit-pool-check', 10, null)),
    /check constraint/i,
  );
  await assert.rejects(
    adapter.guardarTarjeta(tarjeta('unit-pool-roto', 'unit-libro-check', 'Rotas', 'debito', 'CRC', 15, 'unit-pool-check', 10, 'unit-cuenta-check')),
    /check constraint/i,
  );
  await assert.rejects(adapter.guardarPool(pool('unit-limite', 'unit-libro-check', 'Rotas', 'CRC', -500_000)), /check constraint/i);
  await assert.rejects(
    adapter.guardar(registro('unit-moneda', 'unit-libro-check', 'EUR' as Currency, 100, 1_000)),
    /check constraint/i,
  );
  await assert.rejects(
    adapter.guardarIngresoRecurrente(serie('unit-frecuencia', 'unit-libro-check', 'cuenta-1', 5_000, 'CRC', 'diaria' as Frecuencia, 20_000)),
    /check constraint/i,
  );
  assert.equal((await adapter.obtenerTarjetasPorLibro('unit-libro-check')).length, 0);
  assert.equal((await adapter.obtenerPoolsPorLibro('unit-libro-check')).length, 0);
  assert.equal((await adapter.obtenerPorLibro('unit-libro-check')).length, 0);
  await adapter.desconectar();
});

test('el bootstrap de esquema es idempotente: conectar repetido no falla ni duplica', async () => {
  const adapter = new PostgresOnlineAdapter(new DriverFalso());
  await adapter.conectar(null);
  await adapter.conectar(null);
  const ejecuciones = estado.llamadas.filter((llamada) => llamada.metodo === 'ejecuta').map((llamada) => llamada.sql);
  assert.ok(ejecuciones.some((texto) => texto.includes('CREATE TABLE IF NOT EXISTS tarjetas')));
  assert.ok(
    ejecuciones.some((texto) => texto.includes('INSERT INTO sd_esquema (version) VALUES (2) ON CONFLICT DO NOTHING')),
  );
  const versiones = ejecuciones.filter((texto) => texto.startsWith('INSERT INTO sd_esquema'));
  assert.ok(versiones.length >= 2);
  await adapter.desconectar();
});

test('ultimoCambioEn de un libro sin registros es null', async () => {
  const adapter = new PostgresOnlineAdapter(new DriverFalso());
  await adapter.conectar(null);
  assert.equal(await adapter.ultimoCambioEn('unit-libro-vacio'), null);
  await adapter.desconectar();
});
