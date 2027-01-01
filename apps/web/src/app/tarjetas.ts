import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  crearCuenta,
  crearMoneda,
  crearPool,
  crearTarjeta,
  validarLigaduraTarjetaPool,
} from '@saldo-disponible/domain';
import type { Currency, Money, TipoDeTarjeta } from '@saldo-disponible/domain';
import { ServicioDatos } from './servicio-datos';
import type { PoolMemoria, ResultadoEscritura, TarjetaMemoria } from './servicio-datos';

function formatearDinero(monto: Money): string {
  if (monto.currency === 'USD') {
    const enteros = Math.trunc(monto.amount / 100);
    const centavos = String(Math.abs(monto.amount) % 100).padStart(2, '0');
    return `$${enteros}.${centavos}`;
  }
  return `₡${monto.amount}`;
}

function parsearMonto(texto: string, moneda: Currency): number | null {
  const limpio = texto.trim().replace(/,/g, '');
  if (limpio === '') {
    return null;
  }
  const valor = Number(limpio);
  if (!Number.isFinite(valor) || valor < 0) {
    return null;
  }
  if (moneda === 'CRC') {
    return Number.isInteger(valor) ? valor : null;
  }
  const centavos = Math.round(valor * 100);
  return Number.isSafeInteger(centavos) ? centavos : null;
}

function parsearEnteroNoNegativo(texto: string): number | null {
  const limpio = texto.trim();
  if (limpio === '') {
    return null;
  }
  const valor = Number(limpio);
  return Number.isSafeInteger(valor) && valor >= 0 ? valor : null;
}

function textoDeLimite(limite: number, moneda: Currency): string {
  if (moneda === 'USD') {
    return (limite / 100).toFixed(2);
  }
  return String(limite);
}

const DIAS_DE_CORTE: readonly number[] = Array.from({ length: 28 }, (_, indice) => indice + 1);

const TEXTO_APOYO_CORTE =
  'El día de corte se elige entre el 1 y el 28 para que sea válido en cualquier mes: febrero no siempre tiene más de 28 días. El día exacto de tu corte real lo marca el banco; aquí guardamos el día que usas como referencia.';

@Component({
  imports: [FormsModule],
  selector: 'app-tarjetas',
  styleUrl: './tarjetas.css',
  templateUrl: './tarjetas.html',
})
export class Tarjetas {
  protected readonly servicio = inject(ServicioDatos);
  protected readonly tarjetas = this.servicio.tarjetas;
  protected readonly pools = this.servicio.pools;
  protected readonly cuentas = this.servicio.cuentas;
  protected readonly dias = DIAS_DE_CORTE;
  protected readonly textoApoyoCorte = TEXTO_APOYO_CORTE;
  protected readonly tipo = signal<TipoDeTarjeta>('credito');
  protected readonly moneda = signal<Currency>('CRC');
  protected readonly cuentaId = signal<string | null>(null);
  protected readonly editandoId = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);

  protected nombre = '';
  protected textoNombrePool = '';
  protected textoLimite = '';
  protected textoGracia = '';
  protected textoDia = '15';
  protected textoNombreCuentaNueva = '';

  protected elegirTipo(tipo: TipoDeTarjeta): void {
    this.tipo.set(tipo);
    this.aviso.set(null);
  }

  protected elegirMoneda(moneda: Currency): void {
    this.moneda.set(moneda);
    this.aviso.set(null);
  }

  protected seleccionarCuenta(id: string): void {
    this.cuentaId.set(id);
    this.aviso.set(null);
  }

  protected nombreDeCuenta(cuentaId: string): string {
    const cuenta = this.cuentas().find((existente) => existente.id === cuentaId);
    return cuenta === undefined ? 'cuenta eliminada' : cuenta.nombre;
  }

  protected poolDe(tarjeta: TarjetaMemoria): PoolMemoria | null {
    if (tarjeta.poolId === null) {
      return null;
    }
    return this.pools().find((pool) => pool.id === tarjeta.poolId) ?? null;
  }

  protected nombreDePool(tarjeta: TarjetaMemoria): string {
    const pool = this.poolDe(tarjeta);
    return pool === null ? 'pool eliminado' : pool.nombre;
  }

  protected etiquetaDe(tarjeta: TarjetaMemoria): string {
    const partes = [
      tarjeta.tipo === 'credito' ? 'Crédito' : 'Débito',
      `corte el día ${tarjeta.diaDeCorte}`,
    ];
    const pool = this.poolDe(tarjeta);
    if (pool !== null) {
      partes.push(`límite del pool: ${formatearDinero(crearMoneda(pool.moneda, pool.limite))}`);
    }
    if (tarjeta.diasDeGracia !== null) {
      partes.push(`${tarjeta.diasDeGracia} días de gracia`);
    }
    return partes.join(' · ');
  }

  protected editar(tarjeta: TarjetaMemoria): void {
    this.editandoId.set(tarjeta.id);
    this.nombre = tarjeta.nombre;
    this.tipo.set(tarjeta.tipo);
    this.moneda.set(tarjeta.moneda);
    const pool = this.poolDe(tarjeta);
    this.textoNombrePool = pool === null ? '' : pool.nombre;
    this.textoLimite = pool === null ? '' : textoDeLimite(pool.limite, pool.moneda);
    this.textoGracia = tarjeta.diasDeGracia === null ? '' : String(tarjeta.diasDeGracia);
    this.textoDia = String(tarjeta.diaDeCorte);
    this.cuentaId.set(tarjeta.cuentaId);
    this.aviso.set(null);
  }

  protected async eliminar(tarjeta: TarjetaMemoria): Promise<void> {
    const resultado = await this.servicio.eliminarTarjeta(tarjeta.id);
    if (resultado.tipo === 'exitoso') {
      if (this.editandoId() === tarjeta.id) {
        this.resetearFormulario();
      }
    } else {
      this.aviso.set(resultado.mensaje);
    }
  }

  protected async guardar(): Promise<void> {
    if (this.nombre.trim() === '') {
      this.aviso.set('La tarjeta necesita un nombre.');
      return;
    }
    const limite = this.textoLimite.trim() === '' ? null : parsearMonto(this.textoLimite, this.moneda());
    const gracia = this.textoGracia.trim() === '' ? null : parsearEnteroNoNegativo(this.textoGracia);
    if (this.tipo() === 'credito') {
      if (this.textoNombrePool.trim() === '') {
        this.aviso.set('El pool de crédito necesita un nombre.');
        return;
      }
      if (limite === null) {
        this.aviso.set(
          this.moneda() === 'CRC'
            ? 'El límite de crédito debe ser un entero de colones mayor o igual a cero.'
            : 'El límite de crédito debe ser un monto válido en dólares mayor o igual a cero.',
        );
        return;
      }
      if (gracia === null) {
        this.aviso.set('Los días de gracia deben ser un entero mayor o igual a cero.');
        return;
      }
    }
    let cuentaIdFinal: string | null = null;
    if (this.tipo() === 'debito') {
      const seleccionada = this.cuentaId();
      if (seleccionada !== null && this.cuentas().some((existente) => existente.id === seleccionada)) {
        cuentaIdFinal = seleccionada;
      } else {
        const nombreCuenta = this.textoNombreCuentaNueva.trim();
        if (nombreCuenta === '') {
          this.aviso.set(
            'La tarjeta de débito se liga a una cuenta. Selecciona una de la lista o escribe el nombre de una cuenta nueva (su saldo inicial será 0).',
          );
          return;
        }
        const cuentaNueva = crearCuenta(
          this.servicio.nuevaId('cuenta'),
          nombreCuenta,
          crearMoneda(this.moneda(), 0),
          undefined,
          undefined,
          Date.now(),
        );
        const resultadoCuenta = await this.servicio.guardarCuenta(cuentaNueva);
        if (resultadoCuenta.tipo === 'error') {
          this.aviso.set(resultadoCuenta.mensaje);
          return;
        }
        cuentaIdFinal = cuentaNueva.id;
      }
    }
    const actualizadoEn = Date.now();
    const tarjetaId = this.editandoId() ?? this.servicio.nuevaId('tarjeta');
    let poolId: string | null = null;
    if (this.tipo() === 'credito') {
      const existente = this.tarjetas().find((tarjeta) => tarjeta.id === tarjetaId);
      const nombrePool = this.textoNombrePool.trim();
      const poolCompartido = this.pools().find(
        (pool) => pool.nombre === nombrePool && pool.moneda === this.moneda(),
      );
      poolId = existente?.poolId ?? poolCompartido?.id ?? this.servicio.nuevaId('pool');
      const pool = crearPool(poolId, nombrePool, this.moneda(), crearMoneda(this.moneda(), limite as number), actualizadoEn);
      const tarjeta = crearTarjeta(tarjetaId, this.nombre.trim(), 'credito', this.moneda(), Number(this.textoDia), poolId, gracia as number, undefined, actualizadoEn);
      try {
        validarLigaduraTarjetaPool(tarjeta, pool);
      } catch {
        this.aviso.set('El pool de crédito debe ser de la misma moneda que la tarjeta.');
        return;
      }
      const resultadoPool = await this.servicio.guardarPool(pool);
      if (resultadoPool.tipo === 'error') {
        this.aviso.set(resultadoPool.mensaje);
        return;
      }
      const resultado = await this.guardarFilaTarjeta(tarjeta);
      this.aplicarResultado(resultado);
      return;
    }
    const tarjeta = crearTarjeta(tarjetaId, this.nombre.trim(), 'debito', this.moneda(), Number(this.textoDia), undefined, undefined, cuentaIdFinal ?? undefined, actualizadoEn);
    const resultado = await this.guardarFilaTarjeta(tarjeta);
    this.aplicarResultado(resultado);
  }

  private async guardarFilaTarjeta(tarjeta: ReturnType<typeof crearTarjeta>): Promise<ResultadoEscritura> {
    try {
      return await this.servicio.guardarTarjeta({
        id: tarjeta.id,
        nombre: tarjeta.nombre,
        tipo: tarjeta.tipo,
        moneda: tarjeta.moneda,
        diaDeCorte: tarjeta.diaDeCorte,
        poolId: tarjeta.poolId ?? null,
        diasDeGracia: tarjeta.diasDeGracia ?? null,
        cuentaId: tarjeta.cuentaId ?? null,
        actualizadoEn: tarjeta.actualizadoEn,
      });
    } catch {
      return { tipo: 'error', mensaje: 'La tarjeta no se pudo guardar: revisa los campos.' };
    }
  }

  private aplicarResultado(resultado: ResultadoEscritura): void {
    if (resultado.tipo === 'exitoso') {
      this.resetearFormulario();
      this.aviso.set(null);
    } else {
      this.aviso.set(resultado.mensaje);
    }
  }

  private resetearFormulario(): void {
    this.editandoId.set(null);
    this.nombre = '';
    this.textoNombrePool = '';
    this.textoLimite = '';
    this.textoGracia = '';
    this.textoDia = '15';
    this.textoNombreCuentaNueva = '';
    this.cuentaId.set(null);
    this.tipo.set('credito');
    this.moneda.set('CRC');
  }
}
