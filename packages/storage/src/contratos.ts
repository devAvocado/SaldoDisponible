import type { Categoria, Subcategoria } from './catalogo.ts';
import type { Cuenta } from './cuentas.ts';
import type { Pool } from './pools.ts';
import type { Tarjeta } from './tarjetas.ts';
import type { IngresoRecurrente } from './ingresos-recurrentes.ts';
import type { Registro, UsuarioId } from './registro.ts';

export interface LocalStore {
  guardar(registro: Registro): Promise<void>;
  obtenerPorLibro(libroId: string): Promise<Registro[]>;
  obtenerCambiosDesde(libroId: string, desdeTimestamp: number): Promise<Registro[]>;
  eliminar(registroId: string): Promise<void>;
  guardarCuenta(cuenta: Cuenta): Promise<void>;
  obtenerCuentasPorLibro(libroId: string): Promise<Cuenta[]>;
  eliminarCuenta(cuentaId: string): Promise<void>;
  guardarTarjeta(tarjeta: Tarjeta): Promise<void>;
  obtenerTarjetasPorLibro(libroId: string): Promise<Tarjeta[]>;
  eliminarTarjeta(tarjetaId: string): Promise<void>;
  guardarPool(pool: Pool): Promise<void>;
  obtenerPoolsPorLibro(libroId: string): Promise<Pool[]>;
  eliminarPool(poolId: string): Promise<void>;
  guardarIngresoRecurrente(serie: IngresoRecurrente): Promise<void>;
  obtenerIngresosRecurrentesPorLibro(libroId: string): Promise<IngresoRecurrente[]>;
  eliminarIngresoRecurrente(serieId: string): Promise<void>;
  guardarCategoria(categoria: Categoria): Promise<void>;
  obtenerCategoriasPorLibro(libroId: string): Promise<Categoria[]>;
  eliminarCategoria(categoriaId: string): Promise<void>;
  guardarSubcategoria(subcategoria: Subcategoria): Promise<void>;
  obtenerSubcategoriasPorLibro(libroId: string): Promise<Subcategoria[]>;
  eliminarSubcategoria(subcategoriaId: string): Promise<void>;
}

export interface ResultadoPush {
  readonly registroId: string;
  readonly aplicado: boolean;
}

export interface OnlineAdapter {
  conectar(usuarioId: UsuarioId): Promise<void>;
  desconectar(): Promise<void>;
  ultimoCambioEn(libroId: string): Promise<number | null>;
  pull(libroId: string, desdeTimestamp: number): Promise<Registro[]>;
  push(registros: readonly Registro[]): Promise<ResultadoPush[]>;
  guardar(registro: Registro): Promise<void>;
  eliminar(registroId: string): Promise<void>;
  obtenerPorLibro(libroId: string): Promise<Registro[]>;
  guardarCuenta(cuenta: Cuenta): Promise<void>;
  obtenerCuentasPorLibro(libroId: string): Promise<Cuenta[]>;
  eliminarCuenta(cuentaId: string): Promise<void>;
  guardarTarjeta(tarjeta: Tarjeta): Promise<void>;
  obtenerTarjetasPorLibro(libroId: string): Promise<Tarjeta[]>;
  eliminarTarjeta(tarjetaId: string): Promise<void>;
  guardarPool(pool: Pool): Promise<void>;
  obtenerPoolsPorLibro(libroId: string): Promise<Pool[]>;
  eliminarPool(poolId: string): Promise<void>;
  guardarIngresoRecurrente(serie: IngresoRecurrente): Promise<void>;
  obtenerIngresosRecurrentesPorLibro(libroId: string): Promise<IngresoRecurrente[]>;
  eliminarIngresoRecurrente(serieId: string): Promise<void>;
  guardarCategoria(categoria: Categoria): Promise<void>;
  obtenerCategoriasPorLibro(libroId: string): Promise<Categoria[]>;
  eliminarCategoria(categoriaId: string): Promise<void>;
  guardarSubcategoria(subcategoria: Subcategoria): Promise<void>;
  obtenerSubcategoriasPorLibro(libroId: string): Promise<Subcategoria[]>;
  eliminarSubcategoria(subcategoriaId: string): Promise<void>;
}