import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  crearIngresoPuntual,
  crearIngresoRecurrente,
  crearMoneda,
  instanciasVencidas,
  totalDeIngresosPorMoneda,
} from '@saldo-disponible/domain';
import type { Currency, Frecuencia, Money } from '@saldo-disponible/domain';
import { agregarIngresos, cuentas as cuentasEstado, eliminarIngreso, ingresos as ingresosEstado, nuevaId } from './estado-memoria';
import type { IngresoMemoria } from './estado-memoria';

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

function formatearFecha(ms: number): string {
  const momento = new Date(ms);
  const dia = String(momento.getUTCDate()).padStart(2, '0');
  const mes = String(momento.getUTCMonth() + 1).padStart(2, '0');
  return `${dia}/${mes}/${momento.getUTCFullYear()}`;
}

function fechaDelInput(texto: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) {
    return null;
  }
  const [anio, mes, dia] = texto.split('-').map((parte) => Number(parte));
  const ms = Date.UTC(anio, mes - 1, dia);
  const momento = new Date(ms);
  if (
    momento.getUTCFullYear() !== anio ||
    momento.getUTCMonth() !== mes - 1 ||
    momento.getUTCDate() !== dia
  ) {
    return null;
  }
  return ms;
}

function fechaComoTexto(ms: number): string {
  const momento = new Date(ms);
  const anio = momento.getUTCFullYear();
  const mes = String(momento.getUTCMonth() + 1).padStart(2, '0');
  const dia = String(momento.getUTCDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

function textoDeMontoOriginal(monto: Money): string {
  if (monto.currency === 'USD') {
    return (monto.amount / 100).toFixed(2);
  }
  return String(monto.amount);
}

function hoyComoTexto(): string {
  const hoy = new Date();
  const anio = hoy.getFullYear();
  const mes = String(hoy.getMonth() + 1).padStart(2, '0');
  const dia = String(hoy.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

@Component({
  imports: [FormsModule],
  selector: 'app-ingresos',
  styleUrl: './ingresos.css',
  templateUrl: './ingresos.html',
})
export class Ingresos {
  protected readonly cuentas = cuentasEstado;
  protected readonly ingresos = ingresosEstado;
  protected readonly totales = computed(() =>
    totalDeIngresosPorMoneda(this.ingresos().map((ingreso) => ingreso.monto)).map(formatearDinero),
  );
  protected readonly ordenados = computed(() =>
    [...this.ingresos()].sort((a, b) => a.fecha - b.fecha || a.id.localeCompare(b.id)),
  );
  protected readonly cuentaId = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly editandoId = signal<string | null>(null);
  protected readonly montoOriginal = signal<number | null>(null);
  protected readonly monedaFormulario = computed<Currency>(() => {
    const cuenta = this.cuentas().find((existente) => existente.id === this.cuentaId());
    return cuenta?.saldoInicial.currency ?? 'CRC';
  });

  protected textoMonto = '';
  protected textoFecha = hoyComoTexto();
  protected recurrente = false;
  protected frecuencia: Frecuencia = 'mensual';
  protected etiquetaOriginal: string | null = null;

  protected montoModificado(): boolean {
    if (this.editandoId() === null || this.montoOriginal() === null) {
      return false;
    }
    const cuenta = this.cuentas().find((existente) => existente.id === this.cuentaId());
    if (cuenta === undefined) {
      return false;
    }
    const monto = parsearMonto(this.textoMonto, cuenta.saldoInicial.currency);
    return monto !== null && monto !== this.montoOriginal();
  }

  protected editar(ingreso: IngresoMemoria): void {
    this.editandoId.set(ingreso.id);
    const cuenta = this.cuentas().find((existente) => existente.id === ingreso.cuentaId);
    if (cuenta !== undefined) {
      this.cuentaId.set(ingreso.cuentaId);
    }
    this.textoMonto = textoDeMontoOriginal(ingreso.monto);
    this.textoFecha = fechaComoTexto(ingreso.fecha);
    this.etiquetaOriginal = ingreso.etiqueta;
    this.montoOriginal.set(ingreso.monto.amount);
    this.aviso.set(null);
  }

  protected eliminar(ingreso: IngresoMemoria): void {
    eliminarIngreso(ingreso.id);
    if (this.editandoId() === ingreso.id) {
      this.editandoId.set(null);
      this.montoOriginal.set(null);
      this.etiquetaOriginal = null;
      this.textoMonto = '';
      this.textoFecha = hoyComoTexto();
      this.aviso.set(null);
    }
  }

  protected seleccionarCuenta(id: string): void {
    this.cuentaId.set(id);
    this.aviso.set(null);
  }

  protected elegirPuntual(): void {
    this.recurrente = false;
    this.aviso.set(null);
  }

  protected elegirRecurrente(): void {
    this.recurrente = true;
    this.aviso.set(null);
  }

  protected elegirFrecuencia(frecuencia: Frecuencia): void {
    this.frecuencia = frecuencia;
    this.aviso.set(null);
  }

  protected nombreDeCuenta(cuentaId: string): string {
    const cuenta = this.cuentas().find((existente) => existente.id === cuentaId);
    return cuenta === undefined ? cuentaId : cuenta.nombre;
  }

  protected fechaDe(ingreso: IngresoMemoria): string {
    return formatearFecha(ingreso.fecha);
  }

  protected montoDe(ingreso: IngresoMemoria): string {
    return formatearDinero(ingreso.monto);
  }

  protected guardar(): void {
    const cuenta = this.cuentas().find((existente) => existente.id === this.cuentaId());
    if (cuenta === undefined) {
      this.aviso.set('Selecciona la cuenta que recibe el ingreso.');
      return;
    }
    const monto = parsearMonto(this.textoMonto, cuenta.saldoInicial.currency);
    if (monto === null || monto <= 0) {
      this.aviso.set(
        cuenta.saldoInicial.currency === 'CRC'
          ? 'El monto debe ser un entero de colones mayor que cero.'
          : 'El monto debe ser un monto válido en dólares mayor que cero.',
      );
      return;
    }
    const fecha = fechaDelInput(this.textoFecha);
    if (fecha === null) {
      this.aviso.set('La fecha del ingreso no es válida.');
      return;
    }
    try {
      const actualizadoEn = Date.now();
      const idEditando = this.editandoId();
      if (idEditando !== null) {
        const ingreso = crearIngresoPuntual(
          idEditando,
          crearMoneda(cuenta.saldoInicial.currency, monto),
          cuenta.id,
          fecha,
          actualizadoEn,
        );
        agregarIngresos([
          Object.freeze({
            id: ingreso.id,
            cuentaId: ingreso.cuentaId,
            monto: ingreso.monto,
            fecha: ingreso.fecha,
            etiqueta: this.etiquetaOriginal,
          }),
        ]);
      } else if (this.recurrente) {
        const serie = crearIngresoRecurrente(
          nuevaId('serie'),
          crearMoneda(cuenta.saldoInicial.currency, monto),
          cuenta.id,
          this.frecuencia,
          fecha,
          actualizadoEn,
        );
        const etiqueta = `recurrente ${serie.frecuencia}`;
        agregarIngresos(
          instanciasVencidas(serie, new Date()).map((instancia) =>
            Object.freeze({
              id: instancia.id,
              cuentaId: instancia.cuentaId,
              monto: instancia.monto,
              fecha: instancia.fecha,
              etiqueta,
            }),
          ),
        );
      } else {
        const ingreso = crearIngresoPuntual(
          nuevaId('ingreso'),
          crearMoneda(cuenta.saldoInicial.currency, monto),
          cuenta.id,
          fecha,
          actualizadoEn,
        );
        agregarIngresos([
          Object.freeze({
            id: ingreso.id,
            cuentaId: ingreso.cuentaId,
            monto: ingreso.monto,
            fecha: ingreso.fecha,
            etiqueta: null,
          }),
        ]);
      }
      this.textoMonto = '';
      this.editandoId.set(null);
      this.montoOriginal.set(null);
      this.etiquetaOriginal = null;
      this.aviso.set(null);
    } catch {
      this.aviso.set('El ingreso no se pudo registrar: revisa los campos.');
    }
  }
}