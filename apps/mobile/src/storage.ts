import { validarConfiguracion, resolverAdapters } from '@saldo-disponible/storage';
import type { LocalStore, OnlineAdapter } from '@saldo-disponible/storage';
import { crearSqliteLocalStore } from '@saldo-disponible/storage-adapter-sqlite/expo';
import { crearBackendAdapter } from '@saldo-disponible/storage-adapter-backend';
import { servicioAuth } from './auth';
import configuracionRaiz from '../../../storage.config.json';

const urlBackend = process.env.EXPO_PUBLIC_BACKEND_URL?.trim() ?? '';

// Sin URL del backend en el .env el mobile queda 100% offline: se ignora la
// sección online del config raíz y se resuelve solo el store local (AC1 de
// HU-101 y AC1 de HU-108, sin crashear la app).
const configuracion = validarConfiguracion(
  urlBackend === '' ? { local: configuracionRaiz.local } : configuracionRaiz,
);

const fabricasOnline =
  urlBackend === ''
    ? undefined
    : {
        backend: () =>
          crearBackendAdapter({
            urlBase: urlBackend,
            // Sin sesión el token es null y el backend opera como
            // user_id = null (una sola persona, el caso normal).
            obtenerToken: async () => (await servicioAuth?.obtenerToken()) ?? null,
          }),
      };

const adapters = resolverAdapters(configuracion, {
  local: { sqlite: crearSqliteLocalStore },
  online: fabricasOnline,
});

export const store: LocalStore = adapters.local;

export const online: OnlineAdapter | undefined = adapters.online;

export const LIBRO_ID = 'personal';

export function nuevaId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

export function ahoraEnMs(): number {
  return Date.now();
}