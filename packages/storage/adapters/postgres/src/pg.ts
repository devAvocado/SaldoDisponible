import { Pool, types } from 'pg';
import type { OnlineAdapter } from '@saldo-disponible/storage';
import { PostgresOnlineAdapter } from './postgres.ts';
import type { DriverPostgres, Fila, Parametro } from './driver.ts';

types.setTypeParser(20, (valor: string | null) => (valor === null ? null : Number(valor)));
types.setTypeParser(1700, (valor: string | null) => (valor === null ? null : Number(valor)));

class DriverPg implements DriverPostgres {
  private readonly pool: Pool;

  constructor(url: string) {
    this.pool = new Pool({ connectionString: url });
  }

  async ejecuta(sql: string): Promise<void> {
    await this.pool.query(sql);
  }

  async escribe(sql: string, parametros: readonly Parametro[]): Promise<readonly Fila[]> {
    const resultado = await this.pool.query(sql, [...parametros]);
    return resultado.rows as readonly Fila[];
  }

  async lee(sql: string, parametros: readonly Parametro[]): Promise<readonly Fila[]> {
    const resultado = await this.pool.query(sql, [...parametros]);
    return resultado.rows as readonly Fila[];
  }

  async cierra(): Promise<void> {
    await this.pool.end();
  }
}

export function crearPostgresOnlineAdapter(opciones?: Readonly<Record<string, unknown>>): OnlineAdapter {
  const url = typeof opciones?.['url'] === 'string' ? opciones['url'] : process.env['POSTGRES_URL'];
  if (typeof url !== 'string' || url.length === 0) {
    throw new Error(
      'El adapter postgres necesita la URL de la base: opción "url" o la variable POSTGRES_URL en el entorno.',
    );
  }
  return new PostgresOnlineAdapter(new DriverPg(url));
}