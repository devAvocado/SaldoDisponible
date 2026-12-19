import { execFileSync } from 'node:child_process';

let salida;
try {
  salida = execFileSync('git', ['ls-files'], { encoding: 'utf8' });
} catch {
  console.error(
    'check:secretos debe ejecutarse dentro del repo de SaldoDisponible (git ls-files falló).',
  );
  process.exit(1);
}

const rutas = salida.split('\n').filter((ruta) => ruta.length > 0);

const secretos = rutas.filter((ruta) => {
  const nombre = ruta.split('/').pop();
  if (nombre === '.env.example') return false;
  return nombre === '.env' || nombre.startsWith('.env.');
});

if (secretos.length > 0) {
  console.error('Filtración de secretos: hay archivos .env trackeados por git.');
  for (const ruta of secretos) {
    console.error(`  - ${ruta}`);
  }
  console.error('Regla de "Secretos y configuración sensible" (AGENTS.md):');
  console.error('ningún secreto se commitea; los .env reales los ignora .gitignore');
  console.error('y solo la plantilla .env.example (sin valores) se versiona.');
  process.exit(1);
}

console.log('OK: ningún archivo .env está trackeado por git (solo .env.example, sin valores).');
