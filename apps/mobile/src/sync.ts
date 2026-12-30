import { Alert } from 'react-native';
import { generarIngresosVencidos } from './generador';
import { LIBRO_ID, online, store } from './storage';

const PREFIJO_CLAVE_MARCA = 'sd:lastSyncedAt:';

export interface ProveedorMetadatos {
  leerMarca(libroId: string): number;
  guardarMarca(libroId: string, marcaMs: number): void;
}

// Proveedor por defecto de last_synced_at por libro: el polyfill
// expo-sqlite/localStorage/install (ya instalado por auth.ts) respalda la
// marca sin tocar el store ni el contrato (condición 7 de conformidad: el
// manejo de sync vive del lado del cliente, no en el store).
export const proveedorMetadatosLocal: ProveedorMetadatos = {
  leerMarca(libroId: string): number {
    const crudo = localStorage.getItem(`${PREFIJO_CLAVE_MARCA}${libroId}`);
    const marca = crudo === null ? Number.NaN : Number(crudo);
    return Number.isSafeInteger(marca) && marca >= 0 ? marca : 0;
  },
  guardarMarca(libroId: string, marcaMs: number): void {
    localStorage.setItem(`${PREFIJO_CLAVE_MARCA}${libroId}`, String(marcaMs));
  },
};

let cicloEnCurso = false;

// Ciclo de sync con el backend (AC2 de HU-108), fire-and-forget desde el
// listener de AppState en _layout.tsx: no bloquea ninguna escritura personal
// (regla ⚠️ §11.5) y el guard de abajo evita solapamientos. Si no hay adapter
// online es un no-op puro: sin URL en el .env el mobile queda 100% offline.
export async function cicloSincronizacion(
  proveedor: ProveedorMetadatos = proveedorMetadatosLocal,
): Promise<void> {
  if (online === undefined || cicloEnCurso) {
    return;
  }
  cicloEnCurso = true;
  try {
    const marca = proveedor.leerMarca(LIBRO_ID);

    // El generador de ingresos vencidos corre antes del push: las instancias
    // nuevas entran en la cola de este ciclo (idempotencia por ids persistidos).
    await generarIngresosVencidos(store, LIBRO_ID);

    // Cola derivada del store existente (sin tocar el store): cambios desde
    // la marca de sync del libro.
    const pendientes = await store.obtenerCambiosDesde(LIBRO_ID, marca);
    await online.push(pendientes);

    // El valor autoritativo de la marca es el último cambio del servidor
    // (last_change_at, §11.5); se consulta antes del pull para que el pull
    // traiga todo lo publicado hasta ese momento.
    const ultimoCambioEnServidor = await online.ultimoCambioEn(LIBRO_ID);

    const traidos = await online.pull(LIBRO_ID, marca);
    for (const registro of traidos) {
      await store.guardar(registro);
    }

    // La marca se actualiza solo tras el ciclo exitoso; si el servidor no
    // tiene registros del libro (null) se conserva la marca anterior.
    proveedor.guardarMarca(LIBRO_ID, ultimoCambioEnServidor ?? marca);
  } catch (error) {
    // El adapter cliente ya mapea cada familia a su texto de apoyo (verbatim
    // solo para los errores de dinero/constraint); aquí solo se muestra. El
    // reintento llega en el siguiente primer plano (AppState 'active').
    Alert.alert(
      'Sincronización de datos',
      error instanceof Error
        ? error.message
        : 'No pudimos sincronizar tus datos. Revisa tu conexión o inténtalo de nuevo.',
    );
  } finally {
    cicloEnCurso = false;
  }
}