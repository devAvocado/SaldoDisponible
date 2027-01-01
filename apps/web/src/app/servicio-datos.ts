import { Injectable, signal } from '@angular/core';
import type { WritableSignal } from '@angular/core';
import {
  CATEGORIAS_DEFAULT,
  crearCuenta,
  crearMoneda,
  esInstanciaDeSerie,
  instanciasVencidas,
} from '@saldo-disponible/domain';
import type {
  Categoria as FilaCategoria,
  Cuenta as FilaCuenta,
  IngresoRecurrente as FilaSerie,
  Pool as FilaPool,
  Registro,
  Subcategoria as FilaSubcategoria,
  Tarjeta as FilaTarjeta,
} from '@saldo-disponible/storage';
import type {
  Cuenta,
  Currency,
  Gasto,
  IngresoPuntual,
  Money,
  Pool,
  TipoDeTarjeta,
  IngresoRecurrente as SerieRecurrente,
} from '@saldo-disponible/domain';
import { environment } from '../environments/environment';

const LIBRO_ID = 'personal';

export interface IngresoMemoria {
  readonly id: string;
  readonly cuentaId: string;
  readonly monto: Money;
  readonly fecha: number;
  readonly etiqueta: string | null;
}

export interface GastoMemoria {
  readonly id: string;
  readonly cuentaId: string;
  readonly monto: Money;
  readonly fecha: number;
  readonly categoria: string;
  readonly subcategoria?: string;
  readonly detalle?: string;
  readonly comercio?: string;
  readonly actualizadoEn: number;
}

export interface CategoriaMemoria {
  readonly id: string;
  readonly nombre: string;
  readonly actualizadoEn: number;
}

export interface SubcategoriaMemoria {
  readonly id: string;
  readonly categoriaId: string;
  readonly nombre: string;
  readonly actualizadoEn: number;
}

export interface PoolMemoria {
  readonly id: string;
  readonly nombre: string;
  readonly moneda: Currency;
  readonly limite: number;
}

export interface TarjetaMemoria {
  readonly id: string;
  readonly nombre: string;
  readonly tipo: TipoDeTarjeta;
  readonly moneda: Currency;
  readonly diaDeCorte: number;
  readonly poolId: string | null;
  readonly diasDeGracia: number | null;
  readonly cuentaId: string | null;
  readonly actualizadoEn: number;
}

export type ResultadoEscritura =
  | { readonly tipo: 'exitoso' }
  | { readonly tipo: 'error'; readonly mensaje: string };

const TEXTO_SIN_CONEXION =
  'No pudimos conectar con el backend de datos. Revisa tu conexión o inténtalo de nuevo.';

function textoDeFilaCuenta(fila: FilaCuenta): Cuenta {
  return crearCuenta(
    fila.id,
    fila.nombre,
    crearMoneda(fila.moneda, fila.saldoInicial),
    fila.tasaAnualPorCiento,
    fila.montoMinimo === undefined ? undefined : crearMoneda(fila.moneda, fila.montoMinimo),
    fila.actualizadoEn,
  );
}

function filaDeCuenta(cuenta: Cuenta): FilaCuenta {
  return {
    id: cuenta.id,
    libroId: LIBRO_ID,
    nombre: cuenta.nombre,
    moneda: cuenta.saldoInicial.currency,
    saldoInicial: cuenta.saldoInicial.amount,
    ...(cuenta.tasaAnualPorCiento !== undefined ? { tasaAnualPorCiento: cuenta.tasaAnualPorCiento } : {}),
    ...(cuenta.montoMinimo !== undefined ? { montoMinimo: cuenta.montoMinimo.amount } : {}),
    actualizadoEn: cuenta.actualizadoEn,
  };
}

function filaDeRegistroIngreso(ingreso: IngresoPuntual): Registro {
  return Object.freeze({
    id: ingreso.id,
    libroId: LIBRO_ID,
    moneda: ingreso.monto.currency,
    monto: ingreso.monto.amount,
    tipoDeMovimiento: 'ingreso',
    fecha: ingreso.fecha,
    cuentaId: ingreso.cuentaId,
    actualizadoEn: ingreso.actualizadoEn,
  });
}

function filaDeRegistroGasto(gasto: Gasto): Registro {
  return Object.freeze({
    id: gasto.id,
    libroId: LIBRO_ID,
    moneda: gasto.monto.currency,
    monto: gasto.monto.amount,
    tipoDeMovimiento: 'gasto',
    fecha: gasto.fecha,
    cuentaId: gasto.cuentaId,
    categoria: gasto.categoria,
    ...(gasto.subcategoria !== undefined ? { subcategoria: gasto.subcategoria } : {}),
    ...(gasto.detalle !== undefined ? { detalle: gasto.detalle } : {}),
    ...(gasto.comercio !== undefined ? { comercio: gasto.comercio } : {}),
    actualizadoEn: gasto.actualizadoEn,
  });
}

function memoriaDeRegistro(registro: Registro, etiqueta: string | null): IngresoMemoria {
  return Object.freeze({
    id: registro.id,
    cuentaId: registro.cuentaId,
    monto: crearMoneda(registro.moneda, registro.monto),
    fecha: registro.fecha,
    etiqueta,
  });
}

function memoriaDeGasto(registro: Registro): GastoMemoria {
  return Object.freeze({
    id: registro.id,
    cuentaId: registro.cuentaId,
    monto: crearMoneda(registro.moneda, registro.monto),
    fecha: registro.fecha,
    categoria: registro.categoria ?? '',
    ...(registro.subcategoria !== undefined ? { subcategoria: registro.subcategoria } : {}),
    ...(registro.detalle !== undefined ? { detalle: registro.detalle } : {}),
    ...(registro.comercio !== undefined ? { comercio: registro.comercio } : {}),
    actualizadoEn: registro.actualizadoEn,
  });
}

function memoriaDeCategoria(categoria: FilaCategoria): CategoriaMemoria {
  return Object.freeze({
    id: categoria.id,
    nombre: categoria.nombre,
    actualizadoEn: categoria.actualizadoEn,
  });
}

function memoriaDeSubcategoria(subcategoria: FilaSubcategoria): SubcategoriaMemoria {
  return Object.freeze({
    id: subcategoria.id,
    categoriaId: subcategoria.categoriaId,
    nombre: subcategoria.nombre,
    actualizadoEn: subcategoria.actualizadoEn,
  });
}

function filaDePool(pool: Pool): FilaPool {
  return Object.freeze({
    id: pool.id,
    libroId: LIBRO_ID,
    nombre: pool.nombre,
    moneda: pool.moneda,
    limite: pool.limiteCredito.amount,
    actualizadoEn: pool.actualizadoEn,
  });
}

function memoriaDePool(pool: FilaPool): PoolMemoria {
  return Object.freeze({
    id: pool.id,
    nombre: pool.nombre,
    moneda: pool.moneda,
    limite: pool.limite,
  });
}

function memoriaDeTarjeta(tarjeta: FilaTarjeta): TarjetaMemoria {
  return Object.freeze({
    id: tarjeta.id,
    nombre: tarjeta.nombre,
    tipo: tarjeta.tipo,
    moneda: tarjeta.moneda,
    diaDeCorte: tarjeta.diaDeCorte,
    poolId: tarjeta.poolId,
    diasDeGracia: tarjeta.diasDeGracia,
    cuentaId: tarjeta.cuentaId,
    actualizadoEn: tarjeta.actualizadoEn,
  });
}

function etiquetaDeInstancia(id: string, filasSeries: readonly FilaSerie[]): string | null {
  for (const fila of filasSeries) {
    if (esInstanciaDeSerie(id, fila.id)) {
      return `recurrente ${fila.frecuencia}`;
    }
  }
  return null;
}

@Injectable({ providedIn: 'root' })
export class ServicioDatos {
  readonly cuentas: WritableSignal<readonly Cuenta[]> = signal([]);
  readonly ingresos: WritableSignal<readonly IngresoMemoria[]> = signal([]);
  readonly gastos: WritableSignal<readonly GastoMemoria[]> = signal([]);
  readonly categorias: WritableSignal<readonly CategoriaMemoria[]> = signal([]);
  readonly subcategorias: WritableSignal<readonly SubcategoriaMemoria[]> = signal([]);
  readonly tarjetas: WritableSignal<readonly TarjetaMemoria[]> = signal([]);
  readonly pools: WritableSignal<readonly PoolMemoria[]> = signal([]);
  readonly sinBackend: WritableSignal<boolean> = signal(false);
  readonly avisoCarga: WritableSignal<string | null> = signal(null);

  private readonly urlBase = environment.backendUrl.trim();
  private filasSeries: readonly FilaSerie[] = [];
  private contador = 0;

  nuevaId(prefijo: string): string {
    this.contador += 1;
    return `${prefijo}-${Date.now().toString(36)}-${this.contador}`;
  }

  async iniciar(): Promise<void> {
    if (this.urlBase === '') {
      this.sinBackend.set(true);
      return;
    }
    try {
      await this.sembrarCatalogo();
      const filasSeries = await this.leerFamilia<FilaSerie>('ingresos-recurrentes');
      this.filasSeries = filasSeries;
      const registros = await this.leerRegistros();
      const nuevas = this.instanciasNuevas(filasSeries, registros);
      if (nuevas.length > 0) {
        await this.escribirRegistros(nuevas);
      }
      const todos = await this.leerRegistros();
      this.establecerMovimientos(todos);
      this.cuentas.set((await this.leerFamilia<FilaCuenta>('cuentas')).map(textoDeFilaCuenta));
      this.categorias.set((await this.leerFamilia<FilaCategoria>('categorias')).map(memoriaDeCategoria));
      this.subcategorias.set((await this.leerFamilia<FilaSubcategoria>('subcategorias')).map(memoriaDeSubcategoria));
      this.tarjetas.set((await this.leerFamilia<FilaTarjeta>('tarjetas')).map(memoriaDeTarjeta));
      this.pools.set((await this.leerFamilia<FilaPool>('pools')).map(memoriaDePool));
      this.avisoCarga.set(null);
    } catch {
      this.avisoCarga.set(TEXTO_SIN_CONEXION);
    }
  }

  async guardarCuenta(cuenta: Cuenta): Promise<ResultadoEscritura> {
    try {
      await this.escribirFamilia('cuentas', filaDeCuenta(cuenta));
      this.cuentas.set((await this.leerFamilia<FilaCuenta>('cuentas')).map(textoDeFilaCuenta));
      return { tipo: 'exitoso' };
    } catch {
      return { tipo: 'error', mensaje: 'No pudimos guardar la cuenta en el backend. Revisa tu conexión o inténtalo de nuevo.' };
    }
  }

  async eliminarCuenta(id: string): Promise<ResultadoEscritura> {
    try {
      await this.borrarFamilia('cuentas', id);
      this.cuentas.set((await this.leerFamilia<FilaCuenta>('cuentas')).map(textoDeFilaCuenta));
      return { tipo: 'exitoso' };
    } catch {
      return { tipo: 'error', mensaje: 'No pudimos eliminar la cuenta del backend. Revisa tu conexión o inténtalo de nuevo.' };
    }
  }

  async guardarIngresoPuntual(ingreso: IngresoPuntual): Promise<ResultadoEscritura> {
    try {
      await this.escribirRegistros([filaDeRegistroIngreso(ingreso)]);
      this.establecerMovimientos(await this.leerRegistros());
      return { tipo: 'exitoso' };
    } catch {
      return { tipo: 'error', mensaje: 'No pudimos guardar el ingreso en el backend. Revisa tu conexión o inténtalo de nuevo.' };
    }
  }

  async guardarIngresoRecurrente(serie: SerieRecurrente): Promise<ResultadoEscritura> {
    return this.guardarSerie(serie);
  }

  private async guardarSerie(serie: SerieRecurrente): Promise<ResultadoEscritura> {
    try {
      const fila = Object.freeze({
        id: serie.id,
        libroId: LIBRO_ID,
        cuentaId: serie.cuentaId,
        monto: serie.monto.amount,
        moneda: serie.monto.currency,
        frecuencia: serie.frecuencia,
        fechaInicio: serie.fechaInicio,
        actualizadoEn: serie.actualizadoEn,
      });
      await this.escribirFamilia('ingresos-recurrentes', fila);
      const existentes = [...this.filasSeries.filter((existente) => existente.id !== fila.id), fila];
      this.filasSeries = existentes;
      const persistidos = new Set((await this.leerRegistros()).map((registro) => registro.id));
      const nuevas = this.instanciasNuevas(existentes, [], persistidos);
      if (nuevas.length > 0) {
        await this.escribirRegistros(nuevas);
      }
      this.establecerMovimientos(await this.leerRegistros());
      return { tipo: 'exitoso' };
    } catch {
      return { tipo: 'error', mensaje: 'No pudimos guardar el ingreso recurrente en el backend. Revisa tu conexión o inténtalo de nuevo.' };
    }
  }

  async eliminarIngreso(id: string): Promise<ResultadoEscritura> {
    try {
      await this.borrar('/registros', id);
      this.establecerMovimientos(await this.leerRegistros());
      return { tipo: 'exitoso' };
    } catch {
      return { tipo: 'error', mensaje: 'No pudimos eliminar el ingreso del backend. Revisa tu conexión o inténtalo de nuevo.' };
    }
  }

  async guardarGasto(gasto: Gasto): Promise<ResultadoEscritura> {
    try {
      await this.escribirRegistros([filaDeRegistroGasto(gasto)]);
      this.establecerMovimientos(await this.leerRegistros());
      return { tipo: 'exitoso' };
    } catch {
      return { tipo: 'error', mensaje: 'No pudimos guardar el gasto en el backend. Revisa tu conexión o inténtalo de nuevo.' };
    }
  }

  async eliminarGasto(id: string): Promise<ResultadoEscritura> {
    try {
      await this.borrar('/registros', id);
      this.establecerMovimientos(await this.leerRegistros());
      return { tipo: 'exitoso' };
    } catch {
      return { tipo: 'error', mensaje: 'No pudimos eliminar el gasto del backend. Revisa tu conexión o inténtalo de nuevo.' };
    }
  }

  async guardarCategoria(categoria: CategoriaMemoria): Promise<ResultadoEscritura> {
    try {
      await this.escribirFamilia('categorias', { ...categoria, libroId: LIBRO_ID });
      this.categorias.set((await this.leerFamilia<FilaCategoria>('categorias')).map(memoriaDeCategoria));
      return { tipo: 'exitoso' };
    } catch {
      return { tipo: 'error', mensaje: 'No pudimos guardar la categoría en el backend. Revisa tu conexión o inténtalo de nuevo.' };
    }
  }

  async eliminarCategoria(id: string): Promise<ResultadoEscritura> {
    try {
      await this.borrarFamilia('categorias', id);
      this.categorias.set((await this.leerFamilia<FilaCategoria>('categorias')).map(memoriaDeCategoria));
      return { tipo: 'exitoso' };
    } catch {
      return { tipo: 'error', mensaje: 'No pudimos eliminar la categoría del backend. Revisa tu conexión o inténtalo de nuevo.' };
    }
  }

  async guardarSubcategoria(subcategoria: SubcategoriaMemoria): Promise<ResultadoEscritura> {
    try {
      await this.escribirFamilia('subcategorias', { ...subcategoria, libroId: LIBRO_ID });
      this.subcategorias.set((await this.leerFamilia<FilaSubcategoria>('subcategorias')).map(memoriaDeSubcategoria));
      return { tipo: 'exitoso' };
    } catch {
      return { tipo: 'error', mensaje: 'No pudimos guardar la subcategoría en el backend. Revisa tu conexión o inténtalo de nuevo.' };
    }
  }

  async eliminarSubcategoria(id: string): Promise<ResultadoEscritura> {
    try {
      await this.borrarFamilia('subcategorias', id);
      this.subcategorias.set((await this.leerFamilia<FilaSubcategoria>('subcategorias')).map(memoriaDeSubcategoria));
      return { tipo: 'exitoso' };
    } catch {
      return { tipo: 'error', mensaje: 'No pudimos eliminar la subcategoría del backend. Revisa tu conexión o inténtalo de nuevo.' };
    }
  }

  async guardarTarjeta(tarjeta: TarjetaMemoria): Promise<ResultadoEscritura> {
    try {
      await this.escribirFamilia('tarjetas', { ...tarjeta, libroId: LIBRO_ID });
      this.tarjetas.set((await this.leerFamilia<FilaTarjeta>('tarjetas')).map(memoriaDeTarjeta));
      return { tipo: 'exitoso' };
    } catch {
      return { tipo: 'error', mensaje: 'No pudimos guardar la tarjeta en el backend. Revisa tu conexión o inténtalo de nuevo.' };
    }
  }

  async eliminarTarjeta(id: string): Promise<ResultadoEscritura> {
    try {
      await this.borrarFamilia('tarjetas', id);
      this.tarjetas.set((await this.leerFamilia<FilaTarjeta>('tarjetas')).map(memoriaDeTarjeta));
      return { tipo: 'exitoso' };
    } catch {
      return { tipo: 'error', mensaje: 'No pudimos eliminar la tarjeta del backend. Revisa tu conexión o inténtalo de nuevo.' };
    }
  }

  async guardarPool(pool: Pool): Promise<ResultadoEscritura> {
    try {
      await this.escribirFamilia('pools', filaDePool(pool));
      this.pools.set((await this.leerFamilia<FilaPool>('pools')).map(memoriaDePool));
      return { tipo: 'exitoso' };
    } catch {
      return { tipo: 'error', mensaje: 'No pudimos guardar el pool de crédito en el backend. Revisa tu conexión o inténtalo de nuevo.' };
    }
  }

  async eliminarPool(id: string): Promise<ResultadoEscritura> {
    try {
      await this.borrarFamilia('pools', id);
      this.pools.set((await this.leerFamilia<FilaPool>('pools')).map(memoriaDePool));
      return { tipo: 'exitoso' };
    } catch {
      return { tipo: 'error', mensaje: 'No pudimos eliminar el pool de crédito del backend. Revisa tu conexión o inténtalo de nuevo.' };
    }
  }

  private instanciasNuevas(
    filasSeries: readonly FilaSerie[],
    registros: readonly Registro[],
    persistidos: Set<string> = new Set(registros.map((registro) => registro.id)),
  ): Registro[] {
    const nuevas: Registro[] = [];
    for (const fila of filasSeries) {
      const serie = Object.freeze({
        id: fila.id,
        cuentaId: fila.cuentaId,
        monto: crearMoneda(fila.moneda, fila.monto),
        frecuencia: fila.frecuencia,
        fechaInicio: fila.fechaInicio,
        actualizadoEn: fila.actualizadoEn,
      });
      for (const instancia of instanciasVencidas(serie, Date.now())) {
        if (persistidos.has(instancia.id)) {
          continue;
        }
        nuevas.push(
          Object.freeze({
            id: instancia.id,
            libroId: LIBRO_ID,
            moneda: instancia.monto.currency,
            monto: instancia.monto.amount,
            tipoDeMovimiento: 'ingreso',
            fecha: instancia.fecha,
            cuentaId: instancia.cuentaId,
            actualizadoEn: instancia.fecha,
          }),
        );
      }
    }
    return nuevas;
  }

  private establecerMovimientos(registros: readonly Registro[]): void {
    const ingresos = registros
      .filter((registro) => registro.tipoDeMovimiento === 'ingreso')
      .map((registro) => memoriaDeRegistro(registro, etiquetaDeInstancia(registro.id, this.filasSeries)));
    this.ingresos.set(ingresos);
    this.gastos.set(
      registros.filter((registro) => registro.tipoDeMovimiento === 'gasto').map(memoriaDeGasto),
    );
  }

  private async sembrarCatalogo(): Promise<void> {
    const categorias = await this.leerFamilia<FilaCategoria>('categorias');
    if (categorias.length > 0) {
      return;
    }
    const ahora = Date.now();
    for (const nombre of CATEGORIAS_DEFAULT) {
      await this.escribirFamilia('categorias', {
        id: this.nuevaId('categoria'),
        libroId: LIBRO_ID,
        nombre,
        actualizadoEn: ahora,
      });
    }
  }

  private rutaFamilia(familia: string): string {
    return `${this.urlBase}/${familia}?libroId=${encodeURIComponent(LIBRO_ID)}`;
  }

  private async leerFamilia<T>(familia: string): Promise<readonly T[]> {
    const respuesta = await fetch(this.rutaFamilia(familia));
    if (!respuesta.ok) {
      throw new Error(TEXTO_SIN_CONEXION);
    }
    return (await respuesta.json()) as readonly T[];
  }

  private async leerRegistros(): Promise<readonly Registro[]> {
    const respuesta = await fetch(this.rutaFamilia('registros'));
    if (!respuesta.ok) {
      throw new Error(TEXTO_SIN_CONEXION);
    }
    return (await respuesta.json()) as readonly Registro[];
  }

  private async escribirFamilia(familia: string, entidad: object): Promise<void> {
    const respuesta = await fetch(this.rutaFamilia(familia), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(entidad),
    });
    if (!respuesta.ok) {
      throw new Error(TEXTO_SIN_CONEXION);
    }
  }

  private async escribirRegistros(nuevos: readonly Registro[]): Promise<void> {
    const respuesta = await fetch(this.rutaFamilia('registros'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(nuevos),
    });
    if (!respuesta.ok) {
      throw new Error(TEXTO_SIN_CONEXION);
    }
  }

  private async borrar(ruta: string, id: string): Promise<void> {
    const respuesta = await fetch(`${this.urlBase}${ruta}/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (!respuesta.ok) {
      throw new Error(TEXTO_SIN_CONEXION);
    }
  }

  private async borrarFamilia(familia: string, id: string): Promise<void> {
    await this.borrar(`/${familia}`, id);
  }
}
