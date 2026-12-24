import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// El stack local de Supabase lo levanta el gate de forma idempotente: si ya está
// corriendo, `supabase start` sale 0 sin tocar nada (verificado en dic 2026).
// El spec de auth lo requiere; el resto de los specs funciona sin él.
const raizRepo = resolve(
  dirname(dirname(dirname(dirname(fileURLToPath(import.meta.url))))),
);

export default function levantarStackLocal() {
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