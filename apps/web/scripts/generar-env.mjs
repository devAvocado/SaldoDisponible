import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = dirname(dirname(fileURLToPath(import.meta.url)));
const rutaEnv = join(raiz, '.env');
const rutaSalida = join(raiz, 'src', 'environments', 'environment.ts');

function leerClave(contenido, clave) {
  const patron = new RegExp(`^${clave}=(.*)$`, 'm');
  const match = contenido.match(patron);
  if (!match) {
    return '';
  }
  let valor = match[1].trim();
  if ((valor.startsWith('"') && valor.endsWith('"')) || (valor.startsWith("'") && valor.endsWith("'"))) {
    valor = valor.slice(1, -1);
  }
  return valor;
}

function escapar(valor) {
  return valor.replaceAll('\\', '\\\\').replaceAll("'", "\\'");
}

const contenido = existsSync(rutaEnv) ? readFileSync(rutaEnv, 'utf8') : '';
const supabaseUrl = leerClave(contenido, 'SUPABASE_URL');
const supabaseAnonKey = leerClave(contenido, 'SUPABASE_ANON_KEY');
const backendUrl = leerClave(contenido, 'BACKEND_URL');

mkdirSync(dirname(rutaSalida), { recursive: true });
writeFileSync(
  rutaSalida,
  `export const environment = {\n  supabaseUrl: '${escapar(supabaseUrl)}',\n  supabaseAnonKey: '${escapar(supabaseAnonKey)}',\n  backendUrl: '${escapar(backendUrl)}',\n};\n`,
);
console.log('src/environments/environment.ts generado');