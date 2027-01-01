import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { Client, Pool } from 'pg';
import { after, before, test } from 'node:test';
import type { Pool as PoolDeCredito, Registro, Tarjeta } from '@saldo-disponible/storage';
import { conformidadOnlineAdapter } from '@saldo-disponible/storage/conformance-tests';
import { crearPostgresOnlineAdapter } from '@saldo-disponible/storage-adapter-postgres/pg';

const CONTENEDOR = 'sd-integration-pg';
const IMAGEN = 'postgres:17-alpine';
const PUERTO = 5433;
const URL_CONEXION = `postgres://postgres:postgres@127.0.0.1:${PUERTO}/postgres`;
const T0 = 1_766_000_000_000;

function docker(args: readonly string[]): void {
  execFileSync('docker', args, { stdio: 'pipe' });
}

function borrarContenedor(): void {
  try {
    docker(['rm', '--force', CONTENEDOR]);
  } catch {
  }
}

async function consultarListo(): Promise<boolean> {
  const cliente = new Client({ connectionString: URL_CONEXION, connectionTimeoutMillis: 2_000 });
  try {
    await cliente.connect();
    await cliente.query('SELECT 1');
    await cliente.end();
    return true;
  } catch {
    await cliente.end().catch(() => {});
    return false;
  }
}

async function esperarListo(): Promise<void> {
  const inicio = Date.now();
  const limite = 90_000;
  for (;;) {
    if (await consultarListo()) {
      return;
    }
    if (Date.now() - inicio > limite) {
      throw new Error(`El contenedor ${CONTENEDOR} no quedó listo en ${limite} ms.`);
    }
    await new Promise<void>((resolver) => setTimeout(resolver, 500));
  }
}

async function levantarPg(): Promise<void> {
  borrarContenedor();
  docker([
    'run',
    '--name',
    CONTENEDOR,
    '--detach',
    '--publish',
    `127.0.0.1:${PUERTO}:5432`,
    '--env',
    'POSTGRES_PASSWORD=postgres',
    IMAGEN,
  ]);
  await esperarListo();
}

async function apagarPg(): Promise<void> {
  borrarContenedor();
}

const obtenerAdapter = () => crearPostgresOnlineAdapter({ url: URL_CONEXION });

before(async () => {
  await levantarPg();
});

after(async () => {
  await apagarPg();
});

conformidadOnlineAdapter(obtenerAdapter);

test('round-trip exacto de BIGINT en ₡ y $ contra la DB real', async () => {
  const adapter = obtenerAdapter();
  await adapter.conectar(null);
  const granColones: Registro = Object.freeze({
    id: 'pg-bigint-crc',
    libroId: 'libro-bigint',
    moneda: 'CRC',
    monto: 5_000_000_000,
    tipoDeMovimiento: 'gasto',
    fecha: T0,
    cuentaId: 'cuenta-1',
    actualizadoEn: T0 + 1,
  });
  const granDolares: Registro = Object.freeze({
    id: 'pg-bigint-usd',
    libroId: 'libro-bigint',
    moneda: 'USD',
    monto: 3_000_000_000,
    tipoDeMovimiento: 'ingreso',
    fecha: T0,
    cuentaId: 'cuenta-1',
    actualizadoEn: T0 + 2,
  });
  await adapter.guardar(granColones);
  await adapter.guardar(granDolares);
  const porLibro = await adapter.obtenerPorLibro('libro-bigint');
  assert.deepStrictEqual(porLibro, [granColones, granDolares]);
  assert.ok(porLibro.every((registro) => Number.isSafeInteger(registro.monto)));
  assert.ok(porLibro.every((registro) => registro.monto > 2_147_483_647));
  await adapter.desconectar();
});

test('los CHECKs del esquema rechazan datos inválidos contra la DB real', async () => {
  const adapter = obtenerAdapter();
  await adapter.conectar(null);
  const conCorteInvalido: Tarjeta = Object.freeze({
    id: 'pg-check-corte',
    libroId: 'libro-checks',
    nombre: 'Rotas',
    tipo: 'credito',
    moneda: 'CRC',
    diaDeCorte: 29,
    poolId: null,
    diasDeGracia: 10,
    cuentaId: null,
    actualizadoEn: T0 + 1,
  });
  await assert.rejects(adapter.guardarTarjeta(conCorteInvalido), /check constraint/i);
  const poolConLimiteNegativo: PoolDeCredito = Object.freeze({
    id: 'pg-check-pool',
    libroId: 'libro-checks',
    nombre: 'Línea rota',
    moneda: 'CRC',
    limite: -1,
    actualizadoEn: T0 + 2,
  });
  await assert.rejects(adapter.guardarPool(poolConLimiteNegativo), /check constraint/i);
  const creditoSinPool: Tarjeta = Object.freeze({
    id: 'pg-check-sin-pool',
    libroId: 'libro-checks',
    nombre: 'Sin línea',
    tipo: 'credito',
    moneda: 'CRC',
    diaDeCorte: 15,
    poolId: null,
    diasDeGracia: null,
    cuentaId: null,
    actualizadoEn: T0 + 3,
  });
  await assert.rejects(adapter.guardarTarjeta(creditoSinPool), /check constraint/i);
  const debitoConPool: Tarjeta = Object.freeze({
    id: 'pg-check-debito-con-pool',
    libroId: 'libro-checks',
    nombre: 'Débito roto',
    tipo: 'debito',
    moneda: 'CRC',
    diaDeCorte: 15,
    poolId: 'pg-check-pool',
    diasDeGracia: null,
    cuentaId: 'cuenta-1',
    actualizadoEn: T0 + 4,
  });
  await assert.rejects(adapter.guardarTarjeta(debitoConPool), /check constraint/i);
  assert.equal((await adapter.obtenerTarjetasPorLibro('libro-checks')).length, 0);
  assert.equal((await adapter.obtenerPoolsPorLibro('libro-checks')).length, 0);
  await adapter.desconectar();
});

test('un push más viejo no sobrescribe contra la DB real', async () => {
  const adapter = obtenerAdapter();
  await adapter.conectar(null);
  const nuevo: Registro = Object.freeze({
    id: 'pg-lww',
    libroId: 'libro-lww-real',
    moneda: 'CRC',
    monto: 200,
    tipoDeMovimiento: 'gasto',
    fecha: T0,
    cuentaId: 'cuenta-1',
    actualizadoEn: 2_000,
  });
  await adapter.push([nuevo]);
  const viejo: Registro = Object.freeze({ ...nuevo, monto: 99_000, actualizadoEn: 1_000 });
  const resultado = await adapter.push([viejo]);
  assert.equal(resultado[0]?.aplicado, false);
  const pullados = await adapter.pull('libro-lww-real', 0);
  assert.equal(pullados.length, 1);
  assert.equal(pullados[0]?.monto, 200);
  assert.equal(pullados[0]?.actualizadoEn, 2_000);
  await adapter.desconectar();
});

test('las tablas tarjetas y pools no tienen columnas de número de tarjeta ni CVV contra la DB real', async () => {
  const adapter = obtenerAdapter();
  await adapter.conectar(null);
  await adapter.desconectar();
  const pool = new Pool({ connectionString: URL_CONEXION });
  const resultadoTarjetas = await pool.query(
    "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'tarjetas'",
  );
  const columnasTarjetas = (resultadoTarjetas.rows as readonly { column_name: string }[]).map((fila) => fila.column_name);
  const esperadasTarjetas = [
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
  ];
  assert.deepStrictEqual([...columnasTarjetas].sort(), [...esperadasTarjetas].sort());
  const resultadoPools = await pool.query(
    "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'pools'",
  );
  const columnasPools = (resultadoPools.rows as readonly { column_name: string }[]).map((fila) => fila.column_name);
  const esperadasPools = ['id', 'libroId', 'nombre', 'moneda', 'limite', 'actualizadoEn', 'user_id'];
  assert.deepStrictEqual([...columnasPools].sort(), [...esperadasPools].sort());
  await pool.end();
});
