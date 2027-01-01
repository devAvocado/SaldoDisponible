export type { UsuarioId, Registro } from './registro.ts';
export type { Cuenta } from './cuentas.ts';
export type { Pool } from './pools.ts';
export type { Tarjeta } from './tarjetas.ts';
export type { IngresoRecurrente } from './ingresos-recurrentes.ts';
export type { Categoria, Subcategoria } from './catalogo.ts';
export type { LocalStore, OnlineAdapter, ResultadoPush } from './contratos.ts';
export type {
  SeccionAdapter,
  ConfiguracionStorage,
  FabricaLocal,
  FabricaOnline,
  FabricasDeAdapters,
  AdaptersResueltos,
} from './registry.ts';
export { validarConfiguracion, resolverAdapters } from './registry.ts';