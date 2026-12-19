import { openDatabaseSync } from 'expo-sqlite';
import type { LocalStore } from '@saldo-disponible/storage';
import { SqliteLocalStore } from './sqlite.ts';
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

export function crearSqliteLocalStore(
  opciones?: Readonly<Record<string, unknown>>,
): LocalStore {
  const crudo = opciones?.['nombreBaseDatos'];
  const nombreBaseDatos =
    typeof crudo === 'string' && crudo.trim() !== '' ? crudo : 'saldo.db';
  return new SqliteLocalStore(abrirSqliteExpo(nombreBaseDatos));
}