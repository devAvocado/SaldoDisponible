import { DatabaseSync } from 'node:sqlite';
import type { DriverSqlite, Fila } from '../src/driver.ts';

export function abrirSqliteMemoria(): DriverSqlite {
  const baseDatos = new DatabaseSync(':memory:');
  return {
    ejecuta(sql) {
      baseDatos.exec(sql);
    },
    escribe(sql, parametros) {
      baseDatos.prepare(sql).run(...parametros);
    },
    lee(sql, parametros) {
      return baseDatos.prepare(sql).all(...parametros) as readonly Fila[];
    },
    cierra() {
      baseDatos.close();
    },
  };
}