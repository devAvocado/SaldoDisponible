import { execFileSync } from 'node:child_process';

const CONTENEDOR = 'sd-e2e-pg';

const TABLAS_DE_DATOS = 'registros, cuentas, ingresos_recurrentes, categorias, subcategorias, tarjetas, pools';

export function resetearBaseDeDatos(): void {
  execFileSync(
    'docker',
    ['exec', CONTENEDOR, 'psql', '--username', 'postgres', '--command', `TRUNCATE TABLE ${TABLAS_DE_DATOS}`],
    { stdio: 'pipe' },
  );
}