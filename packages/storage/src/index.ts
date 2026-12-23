export type { UsuarioId, Registro } from './registro.ts';
export type { Cuenta } from './cuentas.ts';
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