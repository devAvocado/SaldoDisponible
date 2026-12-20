import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

const RAIZ_DOMINIO = fileURLToPath(new URL('../../domain/', import.meta.url));
const TERMINOS_PROHIBIDOS = /\buser_?id\b|\bsession\b|\bsupabase\b|\bjwt\b|\bauth\b/i;

function archivosTs(directorio: string): string[] {
  const salida: string[] = [];
  for (const entrada of readdirSync(directorio, { withFileTypes: true })) {
    const ruta = join(directorio, entrada.name);
    if (entrada.isDirectory()) {
      salida.push(...archivosTs(ruta));
    } else if (entrada.name.endsWith('.ts')) {
      salida.push(ruta);
    }
  }
  return salida;
}

describe('frontera del dominio', () => {
  it('ningún archivo del dominio menciona identidad ni auth', () => {
    const fuentes = archivosTs(join(RAIZ_DOMINIO, 'src'));
    assert.ok(fuentes.length > 0, 'el dominio debe tener código que verificar');
    for (const archivo of fuentes) {
      const coincidencia = TERMINOS_PROHIBIDOS.exec(readFileSync(archivo, 'utf8'));
      assert.equal(
        coincidencia,
        null,
        `${archivo} introduce identidad en el dominio: ${coincidencia?.[0] ?? ''}`,
      );
    }
  });

  it('el dominio no declara dependencias de auth ni de Supabase', () => {
    const manifiesto = JSON.parse(
      readFileSync(join(RAIZ_DOMINIO, 'package.json'), 'utf8'),
    ) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
    const dependencias = { ...manifiesto.dependencies, ...manifiesto.devDependencies };
    for (const nombre of Object.keys(dependencias)) {
      assert.ok(
        !TERMINOS_PROHIBIDOS.test(nombre),
        `dependencia prohibida en el dominio: ${nombre}`,
      );
    }
  });
});
