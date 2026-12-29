import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const raizRepo = resolve(dirname(dirname(dirname(dirname(fileURLToPath(import.meta.url))))));

const CONTENEDOR_PG = 'sd-e2e-pg';
const IMAGEN_PG = 'postgres:17-alpine';
const PUERTO_PG = 5433;
const PUERTO_BACKEND = 3002;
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

function leerClaveBackendUrl(contenido) {
  const patron = /^BACKEND_URL=(.*)$/m;
  const match = contenido.match(patron);
  return match === null ? '' : match[1].trim();
}

function compilarBackend() {
  const resultado = spawnSync('cargo', ['build'], {
    cwd: join(raizRepo, 'backend'),
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 16 * 1024 * 1024,
  });
  if (resultado.error !== undefined && resultado.error !== null) {
    throw new Error(
      [
        'No se pudo invocar cargo: es un prerequisito nuevo de pnpm test:ui.',
        'Instalación: https://rustup.rs',
      ].join('\n'),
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

function levantarBackend() {
  const proceso = spawn(join(raizRepo, 'backend', 'target', 'debug', 'backend'), [], {
    cwd: join(raizRepo, 'backend'),
    env: { ...process.env, POSTGRES_URL: URL_CONEXION_PG, BACKEND_PORT: String(PUERTO_BACKEND) },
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

async function esperarBackendListo(proceso, obtenerSalida) {
  const inicio = Date.now();
  const limite = 30_000;
  const url = `http://127.0.0.1:${PUERTO_BACKEND}/ultimo-cambio?libroId=e2e`;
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
  let procesoBackend;
  try {
    levantarSupabase();
    const rutaEnvWeb = join(raizRepo, 'apps', 'web', '.env');
    const contenidoEnvWeb = existsSync(rutaEnvWeb) ? readFileSync(rutaEnvWeb, 'utf8') : '';
    if (leerClaveBackendUrl(contenidoEnvWeb) === '') {
      throw new Error(
        'apps/web/.env necesita BACKEND_URL=http://localhost:3002 para que la web hable con el backend del E2E (copia apps/web/.env.example y rellena los valores).',
      );
    }
    compilarBackend();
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
    const backend = levantarBackend();
    procesoBackend = backend.proceso;
    await esperarBackendListo(backend.proceso, backend.obtenerSalida);
  } catch (error) {
    procesoBackend?.kill('SIGTERM');
    borrarContenedorPg();
    throw error;
  }
  return async () => {
    procesoBackend?.kill('SIGTERM');
    borrarContenedorPg();
  };
}