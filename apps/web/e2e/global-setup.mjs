import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const raizRepo = resolve(dirname(dirname(dirname(dirname(fileURLToPath(import.meta.url))))));

const CONTENEDOR_PG = 'sd-e2e-pg';
const IMAGEN_PG = 'postgres:17-alpine';
const PUERTO_PG = 5433;
const PUERTO_RELAY = 3001;
const URL_CONEXION_PG = `postgres://postgres:postgres@127.0.0.1:${PUERTO_PG}/postgres`;

function docker(args) {
  execFileSync('docker', args, { stdio: 'pipe' });
}

function esperarMs(milisegundos) {
  return new Promise((resolver) => setTimeout(resolver, milisegundos));
}

function borrarContenedorPg() {
  try {
    docker(['rm', '--force', CONTENEDOR_PG]);
  } catch {
  }
}

async function esperarPgListo() {
  const inicio = Date.now();
  const limite = 90_000;
  for (;;) {
    const estado = spawnSync(
      'docker',
      ['exec', CONTENEDOR_PG, 'pg_isready', '--username', 'postgres', '--quiet'],
      { stdio: 'pipe' },
    );
    if (estado.status === 0) {
      return;
    }
    if (Date.now() - inicio > limite) {
      throw new Error(
        `El contenedor ${CONTENEDOR_PG} no quedó listo en ${limite} ms. Verifica que Docker esté corriendo.`,
      );
    }
    await esperarMs(500);
  }
}

function leerClaveRelayUrl(contenido) {
  const patron = /^RELAY_URL=(.*)$/m;
  const match = contenido.match(patron);
  return match === null ? '' : match[1].trim();
}

function relayCompilado() {
  return existsSync(join(raizRepo, 'services', 'relay', 'dist', 'index.js'));
}

function levantarRelay() {
  const proceso = spawn(process.execPath, ['dist/index.js'], {
    cwd: join(raizRepo, 'services', 'relay'),
    env: { ...process.env, POSTGRES_URL: URL_CONEXION_PG, RELAY_PORT: String(PUERTO_RELAY) },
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

async function esperarRelayListo(proceso, obtenerSalida) {
  const inicio = Date.now();
  const limite = 30_000;
  const url = `http://127.0.0.1:${PUERTO_RELAY}/ultimo-cambio?libroId=e2e`;
  for (;;) {
    try {
      await fetch(url);
      return;
    } catch {
    }
    if (proceso.exitCode !== null) {
      throw new Error(`El relay terminó con código ${proceso.exitCode}. Salida: ${obtenerSalida()}`);
    }
    if (Date.now() - inicio > limite) {
      throw new Error(`El relay no respondió en ${limite} ms. Salida: ${obtenerSalida()}`);
    }
    await esperarMs(500);
  }
}

function levantarSupabase() {
  try {
    execFileSync('supabase', ['start'], { cwd: raizRepo, encoding: 'utf8' });
  } catch (error) {
    const detalle = `${error.stdout ?? ''}${error.stderr ?? ''}`.trim();
    throw new Error(
      [
        'No se pudo levantar el stack local de Supabase (necesario para el spec de auth).',
        'Verifica que la CLI de Supabase esté instalada y que Docker esté corriendo:',
        '  https://supabase.com/docs/guides/cli/getting-started',
        detalle === '' ? '' : `Detalle del CLI: ${detalle}`,
      ]
        .filter((linea) => linea !== '')
        .join('\n'),
    );
  }
}

export default async function levantarStack() {
  let procesoRelay;
  try {
    levantarSupabase();
    const rutaEnvWeb = join(raizRepo, 'apps', 'web', '.env');
    const contenidoEnvWeb = existsSync(rutaEnvWeb) ? readFileSync(rutaEnvWeb, 'utf8') : '';
    if (leerClaveRelayUrl(contenidoEnvWeb) === '') {
      throw new Error(
        'apps/web/.env necesita RELAY_URL=http://localhost:3001 para que la web hable con el relay del E2E (copia apps/web/.env.example y rellena los valores).',
      );
    }
    if (!relayCompilado()) {
      throw new Error('El relay no está compilado: ejecuta `pnpm -r build` desde la raíz antes de correr los E2E.');
    }
    borrarContenedorPg();
    docker([
      'run',
      '--name',
      CONTENEDOR_PG,
      '--detach',
      '--publish',
      `127.0.0.1:${PUERTO_PG}:5432`,
      '--env',
      'POSTGRES_PASSWORD=postgres',
      IMAGEN_PG,
    ]);
    await esperarPgListo();
    const relay = levantarRelay();
    procesoRelay = relay.proceso;
    await esperarRelayListo(relay.proceso, relay.obtenerSalida);
  } catch (error) {
    procesoRelay?.kill('SIGTERM');
    borrarContenedorPg();
    throw error;
  }
  return async () => {
    procesoRelay?.kill('SIGTERM');
    borrarContenedorPg();
  };
}