import { openDatabaseSync } from 'expo-sqlite';
import type { DriverSqlite, Fila } from './driver.ts';

export function abrirSqliteExpo(nombreBaseDatos: string): DriverSqlite {
  const baseDatos = openDatabaseSync(nombreBaseDatos);
  return {
    ejecuta(sql) {
      baseDatos.execSync(sql);
    },
    escribe(sql, parametros) {
      baseDatos.runSync(sql, [...parametros]);
    },
    lee(sql, parametros) {
      return baseDatos.getAllSync<Fila>(sql, [...parametros]);
    },
    cierra() {
      baseDatos.closeSync();
    },
  };
}