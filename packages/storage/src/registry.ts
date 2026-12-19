import type { LocalStore, OnlineAdapter } from './contratos.ts';

export interface SeccionAdapter {
  readonly adapter: string;
  readonly opciones?: Readonly<Record<string, unknown>>;
}

export interface ConfiguracionStorage {
  readonly local: SeccionAdapter;
  readonly online?: SeccionAdapter;
}

export type FabricaLocal = (opciones?: Readonly<Record<string, unknown>>) => LocalStore;
export type FabricaOnline = (opciones?: Readonly<Record<string, unknown>>) => OnlineAdapter;

export interface FabricasDeAdapters {
  readonly local: Readonly<Record<string, FabricaLocal>>;
  readonly online?: Readonly<Record<string, FabricaOnline>>;
}

export interface AdaptersResueltos {
  readonly local: LocalStore;
  readonly online?: OnlineAdapter;
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function listaDeNombres(mapa: Readonly<Record<string, unknown>>): string {
  const nombres = Object.keys(mapa);
  return nombres.length > 0 ? nombres.join(', ') : '(ninguno)';
}

function validarSeccion(valor: unknown, nombreSeccion: string): SeccionAdapter {
  if (!esObjeto(valor)) {
    throw new Error(
      `La sección "${nombreSeccion}" de storage.config.json debe ser un objeto con la clave "adapter".`,
    );
  }
  const clavesExtra = Object.keys(valor).filter((clave) => clave !== 'adapter' && clave !== 'opciones');
  if (clavesExtra.length > 0) {
    throw new Error(
      `La sección "${nombreSeccion}" de storage.config.json solo admite "adapter" y "opciones" (claves extra encontradas: ${clavesExtra.join(', ')}). Las credenciales van en el .env que lee el adapter, nunca en el config.`,
    );
  }
  const adapter = valor['adapter'];
  if (typeof adapter !== 'string' || adapter.trim() === '') {
    throw new Error(
      `La sección "${nombreSeccion}" de storage.config.json necesita la clave "adapter" con un nombre no vacío.`,
    );
  }
  const opciones = valor['opciones'];
  if (opciones !== undefined && !esObjeto(opciones)) {
    throw new Error(
      `La sección "${nombreSeccion}" de storage.config.json necesita "opciones" como objeto o nada.`,
    );
  }
  return Object.freeze({
    adapter,
    opciones: opciones as Readonly<Record<string, unknown>> | undefined,
  });
}

export function validarConfiguracion(entrada: unknown): ConfiguracionStorage {
  if (!esObjeto(entrada)) {
    throw new Error('storage.config.json debe ser un objeto JSON con la sección "local".');
  }
  if (entrada['local'] === undefined) {
    throw new Error(
      'storage.config.json necesita la sección "local": el store offline es obligatorio (local-first).',
    );
  }
  const clavesExtra = Object.keys(entrada).filter((clave) => clave !== 'local' && clave !== 'online');
  if (clavesExtra.length > 0) {
    throw new Error(
      `storage.config.json solo admite las secciones "local" y "online" (secciones extra encontradas: ${clavesExtra.join(', ')}). El config selecciona el adapter y no guarda secretos: las credenciales van en el .env que lee el adapter.`,
    );
  }
  const local = validarSeccion(entrada['local'], 'local');
  const online = entrada['online'] !== undefined ? validarSeccion(entrada['online'], 'online') : undefined;
  return Object.freeze({ local, online });
}

export function resolverAdapters(
  configuracion: ConfiguracionStorage,
  fabricas: FabricasDeAdapters,
): AdaptersResueltos {
  const nombreLocal = configuracion.local.adapter;
  const fabricaLocal = fabricas.local[nombreLocal];
  if (fabricaLocal === undefined) {
    throw new Error(
      `El config pide el adapter local "${nombreLocal}" pero no está registrado en la app. Registrados: ${listaDeNombres(fabricas.local)}.`,
    );
  }
  const local = fabricaLocal(configuracion.local.opciones);

  if (configuracion.online === undefined) {
    return Object.freeze({ local });
  }

  const nombreOnline = configuracion.online.adapter;
  const fabricaOnline = fabricas.online?.[nombreOnline];
  if (fabricaOnline === undefined) {
    throw new Error(
      `El config pide el adapter online "${nombreOnline}" pero no está registrado en la app. Registrados: ${listaDeNombres(fabricas.online ?? {})}.`,
    );
  }
  const online = fabricaOnline(configuracion.online.opciones);
  return Object.freeze({ local, online });
}