import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { Client } from 'pg';
import type {
  Categoria,
  Cuenta,
  IngresoRecurrente,
  OnlineAdapter,
  Pool,
  Registro,
  Subcategoria,
  Tarjeta,
  UsuarioId,
} from '@saldo-disponible/storage';
import { conformidadOnlineAdapter } from '@saldo-disponible/storage/conformance-tests';
import { crearBackendAdapter } from '@saldo-disponible/storage-adapter-backend';

const CONTENEDOR = 'sd-backend-http-pg';
const IMAGEN = 'postgres:17-alpine';
const PUERTO_BACKEND = 3005;
const URL_BASE = `http://127.0.0.1:${PUERTO_BACKEND}`;
const SECRETO_JWT = 'secreto-de-pruebas-backend-http';
const T0 = 1_766_000_000_000;

const raizRepo = resolve(dirname(dirname(dirname(dirname(fileURLToPath(import.meta.url))))));

let procesoBackend: ReturnType<typeof spawn> | null = null;
let urlConexion = '';

function docker(args: readonly string[]): void {
  execFileSync('docker', args, { stdio: 'pipe' });
}

function borrarContenedor(): void {
  try {
    docker(['rm', '--force', CONTENEDOR]);
  } catch {
  }
}

function esperarMs(milisegundos: number): Promise<void> {
  return new Promise((resolver) => setTimeout(resolver, milisegundos));
}

async function consultarPgListo(): Promise<boolean> {
  const cliente = new Client({ connectionString: urlConexion, connectionTimeoutMillis: 2_000 });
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

async function esperarPgListo(): Promise<void> {
  const inicio = Date.now();
  const limite = 90_000;
  for (;;) {
    if (await consultarPgListo()) {
      return;
    }
    if (Date.now() - inicio > limite) {
      throw new Error(`El contenedor ${CONTENEDOR} no quedó listo en ${limite} ms.`);
    }
    await esperarMs(500);
  }
}

function leerPuertoAsignado(): number {
  const resultado = spawnSync('docker', ['port', CONTENEDOR, '5432/tcp'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const primeraLinea = (resultado.stdout ?? '').trim().split('\n')[0]?.trim() ?? '';
  const puerto = Number(primeraLinea.split(':').at(-1));
  if (resultado.status !== 0 || primeraLinea === '' || !Number.isSafeInteger(puerto)) {
    throw new Error(
      `No se pudo leer el puerto que Docker asignó al contenedor ${CONTENEDOR}: docker port devolvió "${primeraLinea}" con estado ${resultado.status ?? 'desconocido'}.`,
    );
  }
  return puerto;
}

async function levantarPg(): Promise<void> {
  borrarContenedor();
  docker([
    'run',
    '--name',
    CONTENEDOR,
    '--detach',
    '--publish',
    '127.0.0.1:0:5432',
    '--env',
    'POSTGRES_PASSWORD=postgres',
    IMAGEN,
  ]);
  urlConexion = `postgres://postgres:postgres@127.0.0.1:${leerPuertoAsignado()}/postgres`;
  await esperarPgListo();
}

function compilarBackend(): void {
  const resultado = spawnSync('cargo', ['build'], {
    cwd: join(raizRepo, 'backend'),
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 16 * 1024 * 1024,
  });
  if (resultado.error !== undefined && resultado.error !== null) {
    throw new Error(
      'No se pudo invocar cargo: es un prerequisito de pnpm test:integration. Instalación: https://rustup.rs',
    );
  }
  if (resultado.status !== 0) {
    const detalle = `${resultado.stdout ?? ''}${resultado.stderr ?? ''}`.trim();
    throw new Error(
      [
        'No se pudo compilar el backend (cargo build en backend/).',
        detalle === '' ? '' : `Detalle: ${detalle}`,
      ]
        .filter((linea) => linea !== '')
        .join('\n'),
    );
  }
}

function levantarBackend(): { proceso: ReturnType<typeof spawn>; obtenerSalida: () => string } {
  const proceso = spawn(join(raizRepo, 'backend', 'target', 'debug', 'backend'), [], {
    cwd: join(raizRepo, 'backend'),
    env: {
      ...process.env,
      POSTGRES_URL: urlConexion,
      BACKEND_PORT: String(PUERTO_BACKEND),
      SUPABASE_JWT_SECRET: SECRETO_JWT,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let salida = '';
  proceso.stdout?.setEncoding('utf8');
  proceso.stdout?.on('data', (fragmento) => {
    salida += fragmento;
  });
  proceso.stderr?.setEncoding('utf8');
  proceso.stderr?.on('data', (fragmento) => {
    salida += fragmento;
  });
  return { proceso, obtenerSalida: () => salida.trim() };
}

async function esperarBackendListo(
  proceso: ReturnType<typeof spawn>,
  obtenerSalida: () => string,
): Promise<void> {
  const inicio = Date.now();
  const limite = 30_000;
  const url = `${URL_BASE}/ultimo-cambio?libroId=harness-backend-http`;
  for (;;) {
    try {
      await fetch(url);
      return;
    } catch {
    }
    if (proceso.exitCode !== null) {
      throw new Error(`El backend terminó con código ${proceso.exitCode}. Salida: ${obtenerSalida()}`);
    }
    if (Date.now() - inicio > limite) {
      throw new Error(`El backend no respondió en ${limite} ms. Salida: ${obtenerSalida()}`);
    }
    await esperarMs(500);
  }
}

function mintToken(usuarioId: string, secreto: string = SECRETO_JWT): string {
  const base64url = (texto: string): string => Buffer.from(texto).toString('base64url');
  const encabezado = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const claims = base64url(
    JSON.stringify({ sub: usuarioId, exp: Math.floor(Date.now() / 1000) + 3_600 }),
  );
  const cuerpoSinFirma = `${encabezado}.${claims}`;
  const firma = createHmac('sha256', secreto).update(cuerpoSinFirma).digest('base64url');
  return `${cuerpoSinFirma}.${firma}`;
}

function obtenerAdapter(usuarioId: UsuarioId): OnlineAdapter {
  return crearBackendAdapter({
    urlBase: URL_BASE,
    obtenerToken: usuarioId === null ? undefined : () => Promise.resolve(mintToken(usuarioId)),
  });
}

function registroBase(id: string, libroId: string, monto: number, actualizadoEn: number): Registro {
  return Object.freeze({
    id,
    libroId,
    moneda: 'CRC' as const,
    monto,
    tipoDeMovimiento: 'gasto' as const,
    fecha: T0,
    cuentaId: 'cuenta-1',
    actualizadoEn,
  });
}

before(async () => {
  await levantarPg();
  compilarBackend();
  const levantado = levantarBackend();
  procesoBackend = levantado.proceso;
  await esperarBackendListo(levantado.proceso, levantado.obtenerSalida);
});

after(async () => {
  procesoBackend?.kill('SIGTERM');
  borrarContenedor();
});

conformidadOnlineAdapter(obtenerAdapter);

test('round-trip exacto de montos mayores a 2³¹ por push y pull del camino HTTP', async () => {
  const adapter = obtenerAdapter(null);
  await adapter.conectar(null);
  const granColones: Registro = Object.freeze({
    id: 'http-bigint-crc',
    libroId: 'libro-http-bigint',
    moneda: 'CRC',
    monto: 5_000_000_000,
    tipoDeMovimiento: 'gasto',
    fecha: T0,
    cuentaId: 'cuenta-1',
    actualizadoEn: T0 + 1,
  });
  const granDolares: Registro = Object.freeze({
    id: 'http-bigint-usd',
    libroId: 'libro-http-bigint',
    moneda: 'USD',
    monto: 3_000_000_000,
    tipoDeMovimiento: 'ingreso',
    fecha: T0,
    cuentaId: 'cuenta-1',
    actualizadoEn: T0 + 2,
  });
  await adapter.push([granColones, granDolares]);
  const pullados = await adapter.pull('libro-http-bigint', 0);
  assert.deepStrictEqual(pullados, [granColones, granDolares]);
  assert.ok(pullados.every((registro) => registro.monto > 2_147_483_647));
  await adapter.desconectar();
});

test('los CHECKs del esquema llegan verbatim por el camino HTTP', async () => {
  const adapter = obtenerAdapter(null);
  await adapter.conectar(null);
  const conCorteInvalido: Tarjeta = Object.freeze({
    id: 'http-check-corte',
    libroId: 'libro-http-checks',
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
  const poolConLimiteNegativo: Pool = Object.freeze({
    id: 'http-check-pool',
    libroId: 'libro-http-checks',
    nombre: 'Línea rota',
    moneda: 'CRC',
    limite: -1,
    actualizadoEn: T0 + 2,
  });
  await assert.rejects(adapter.guardarPool(poolConLimiteNegativo), /check constraint/i);
  const creditoSinPool: Tarjeta = Object.freeze({
    id: 'http-check-sin-pool',
    libroId: 'libro-http-checks',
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
    id: 'http-check-debito-con-pool',
    libroId: 'libro-http-checks',
    nombre: 'Débito roto',
    tipo: 'debito',
    moneda: 'CRC',
    diaDeCorte: 15,
    poolId: 'http-check-pool',
    diasDeGracia: null,
    cuentaId: 'cuenta-1',
    actualizadoEn: T0 + 4,
  });
  await assert.rejects(adapter.guardarTarjeta(debitoConPool), /check constraint/i);
  assert.equal((await adapter.obtenerTarjetasPorLibro('libro-http-checks')).length, 0);
  assert.equal((await adapter.obtenerPoolsPorLibro('libro-http-checks')).length, 0);
  await adapter.desconectar();
});

test('un push más viejo no sobrescribe por el camino HTTP', async () => {
  const adapter = obtenerAdapter(null);
  await adapter.conectar(null);
  const nuevo = registroBase('http-lww', 'libro-http-lww', 200, 2_000);
  await adapter.push([nuevo]);
  const viejo = Object.freeze({ ...nuevo, monto: 99_000, actualizadoEn: 1_000 });
  const resultado = await adapter.push([viejo]);
  assert.equal(resultado[0]?.aplicado, false);
  const pullados = await adapter.pull('libro-http-lww', 0);
  assert.equal(pullados.length, 1);
  assert.equal(pullados[0]?.monto, 200);
  assert.equal(pullados[0]?.actualizadoEn, 2_000);
  await adapter.desconectar();
});

test('el push doble es idempotente por el camino HTTP', async () => {
  const adapter = obtenerAdapter(null);
  await adapter.conectar(null);
  const lote = [registroBase('http-idem-1', 'libro-http-idem', 250, 1_000), registroBase('http-idem-2', 'libro-http-idem', 300, 1_000)];
  const primero = await adapter.push(lote);
  const segundo = await adapter.push(lote);
  assert.deepEqual(segundo, primero);
  assert.equal((await adapter.pull('libro-http-idem', 0)).length, 2);
  await adapter.desconectar();
});

test('el CRUD de las 6 familias viaja por el camino HTTP', async () => {
  const adapter = obtenerAdapter(null);
  await adapter.conectar(null);

  const cuenta: Cuenta = Object.freeze({
    id: 'http-cuenta-1',
    libroId: 'libro-http-familias',
    nombre: 'Ahorro',
    moneda: 'CRC',
    saldoInicial: 1_000_000,
    actualizadoEn: T0 + 1,
  });
  await adapter.guardarCuenta(cuenta);
  assert.deepStrictEqual(await adapter.obtenerCuentasPorLibro('libro-http-familias'), [cuenta]);
  await adapter.eliminarCuenta(cuenta.id);
  assert.equal((await adapter.obtenerCuentasPorLibro('libro-http-familias')).length, 0);

  const pool: Pool = Object.freeze({
    id: 'http-pool-1',
    libroId: 'libro-http-familias',
    nombre: 'Línea principal',
    moneda: 'CRC',
    limite: 2_000_000,
    actualizadoEn: T0 + 2,
  });
  await adapter.guardarPool(pool);
  assert.deepStrictEqual(await adapter.obtenerPoolsPorLibro('libro-http-familias'), [pool]);
  await adapter.eliminarPool(pool.id);
  assert.equal((await adapter.obtenerPoolsPorLibro('libro-http-familias')).length, 0);

  const tarjeta: Tarjeta = Object.freeze({
    id: 'http-tarjeta-1',
    libroId: 'libro-http-familias',
    nombre: 'Crédito',
    tipo: 'credito',
    moneda: 'CRC',
    diaDeCorte: 15,
    poolId: 'http-pool-1',
    diasDeGracia: 10,
    cuentaId: null,
    actualizadoEn: T0 + 3,
  });
  await adapter.guardarTarjeta(tarjeta);
  assert.deepStrictEqual(await adapter.obtenerTarjetasPorLibro('libro-http-familias'), [tarjeta]);
  await adapter.eliminarTarjeta(tarjeta.id);
  assert.equal((await adapter.obtenerTarjetasPorLibro('libro-http-familias')).length, 0);

  const serie: IngresoRecurrente = Object.freeze({
    id: 'http-serie-1',
    libroId: 'libro-http-familias',
    cuentaId: 'cuenta-1',
    monto: 500_000,
    moneda: 'CRC',
    frecuencia: 'mensual',
    fechaInicio: T0,
    actualizadoEn: T0 + 3,
  });
  await adapter.guardarIngresoRecurrente(serie);
  assert.deepStrictEqual(await adapter.obtenerIngresosRecurrentesPorLibro('libro-http-familias'), [serie]);
  await adapter.eliminarIngresoRecurrente(serie.id);
  assert.equal((await adapter.obtenerIngresosRecurrentesPorLibro('libro-http-familias')).length, 0);

  const categoria: Categoria = Object.freeze({
    id: 'http-categoria-1',
    libroId: 'libro-http-familias',
    nombre: 'Comida',
    actualizadoEn: T0 + 4,
  });
  await adapter.guardarCategoria(categoria);
  assert.deepStrictEqual(await adapter.obtenerCategoriasPorLibro('libro-http-familias'), [categoria]);
  await adapter.eliminarCategoria(categoria.id);
  assert.equal((await adapter.obtenerCategoriasPorLibro('libro-http-familias')).length, 0);

  const subcategoria: Subcategoria = Object.freeze({
    id: 'http-subcategoria-1',
    libroId: 'libro-http-familias',
    categoriaId: categoria.id,
    nombre: 'Desayuno',
    actualizadoEn: T0 + 5,
  });
  await adapter.guardarSubcategoria(subcategoria);
  assert.deepStrictEqual(await adapter.obtenerSubcategoriasPorLibro('libro-http-familias'), [subcategoria]);
  await adapter.eliminarSubcategoria(subcategoria.id);
  assert.equal((await adapter.obtenerSubcategoriasPorLibro('libro-http-familias')).length, 0);

  await adapter.desconectar();
});

test('usuarioId null sin header es el caso normal por el camino HTTP', async () => {
  const anonimo = obtenerAdapter(null);
  await anonimo.conectar(null);
  const registro = registroBase('http-anonimo-1', 'libro-http-anonimo', 400, T0 + 1);
  await anonimo.guardar(registro);
  assert.deepStrictEqual(await anonimo.obtenerPorLibro('libro-http-anonimo'), [registro]);
  await anonimo.desconectar();

  const acotado = obtenerAdapter('usuario-http-acotado');
  await acotado.conectar('usuario-http-acotado');
  assert.equal((await acotado.obtenerPorLibro('libro-http-anonimo')).length, 0);
  await acotado.desconectar();
});

test('OPTIONS responde 204 por el camino HTTP', async () => {
  const respuesta = await fetch(`${URL_BASE}/registros`, { method: 'OPTIONS' });
  assert.equal(respuesta.status, 204);
});

test('los fallos por HTTP se mapean a texto de apoyo o verbatim restringido', async () => {
  const adapterMuerto = crearBackendAdapter({ urlBase: 'http://127.0.0.1:1' });
  await assert.rejects(adapterMuerto.push([registroBase('http-muerto', 'libro-http-muerto', 100, 1_000)]), /No pudimos conectar con el backend de datos/);

  const adapterFirmaAjena = crearBackendAdapter({
    urlBase: URL_BASE,
    obtenerToken: () => Promise.resolve(mintToken('usuario-firma-ajena', 'secreto-ajeno-de-pruebas')),
  });
  await assert.rejects(adapterFirmaAjena.guardar(registroBase('http-firma-ajena', 'libro-http-firma', 100, 1_000)), /No pudimos guardar el gasto/);
});
