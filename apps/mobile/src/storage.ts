import { validarConfiguracion, resolverAdapters } from '@saldo-disponible/storage';
import type { LocalStore } from '@saldo-disponible/storage';
import { crearSqliteLocalStore } from '@saldo-disponible/storage-adapter-sqlite/expo';

const configuracion = validarConfiguracion({ local: { adapter: 'sqlite' } });
const adapters = resolverAdapters(configuracion, { local: { sqlite: crearSqliteLocalStore } });

export const store: LocalStore = adapters.local;

export const LIBRO_ID = 'personal';

export function nuevaId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

export function ahoraEnMs(): number {
  return Date.now();
}