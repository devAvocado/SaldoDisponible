import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  CATEGORIAS_DEFAULT,
  crearGasto,
  crearMoneda,
  totalDeGastosPorMoneda,
} from '@saldo-disponible/domain';
import type { Currency, Money } from '@saldo-disponible/domain';
import { agregarGastos, cuentas as cuentasEstado, gastos as gastosEstado, nuevaId } from './estado-memoria';
import type { GastoMemoria } from './estado-memoria';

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

function hoyComoTexto(): string {
  const hoy = new Date();
  const anio = hoy.getFullYear();
  const mes = String(hoy.getMonth() + 1).padStart(2, '0');
  const dia = String(hoy.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

function enMesActual(fechaMs: number): boolean {
  const hoy = new Date();
  const momento = new Date(fechaMs);
  return momento.getUTCFullYear() === hoy.getUTCFullYear() && momento.getUTCMonth() === hoy.getUTCMonth();
}

function textoOpcional(valor: string): string | undefined {
  const limpio = valor.trim();
  return limpio === '' ? undefined : limpio;
}

@Component({
  imports: [FormsModule],
  selector: 'app-gastos',
  styleUrl: './gastos.css',
  templateUrl: './gastos.html',
})
export class Gastos {
  protected readonly categorias = CATEGORIAS_DEFAULT;
  protected readonly cuentas = cuentasEstado;
  protected readonly gastos = gastosEstado;
  protected readonly totales = computed(() =>
    totalDeGastosPorMoneda(this.gastos().map((gasto) => gasto.monto)).map(formatearDinero),
  );
  protected readonly ordenados = computed(() =>
    [...this.gastos()].sort((a, b) => b.fecha - a.fecha || a.id.localeCompare(b.id)),
  );
  protected readonly comercios = computed(() => {
    const nombres = new Set<string>();
    for (const gasto of this.gastos()) {
      if (gasto.comercio !== undefined) {
        nombres.add(gasto.comercio);
      }
    }
    return Array.from(nombres).sort((a, b) => a.localeCompare(b));
  });
  protected readonly comercioSel = signal<string | null>(null);
  protected readonly verTodoComercio = signal(false);
  protected readonly comprasDelComercio = computed(() =>
    this.ordenados().filter((gasto) => gasto.comercio === this.comercioSel()),
  );
  protected readonly comprasDelMes = computed(() =>
    this.comprasDelComercio().filter((gasto) => enMesActual(gasto.fecha)),
  );
  protected readonly visiblesDelComercio = computed(() =>
    this.verTodoComercio() ? this.comprasDelComercio() : this.comprasDelMes(),
  );
  protected readonly totalesComercio = computed(() => {
    const totales = totalDeGastosPorMoneda(
      this.visiblesDelComercio().map((gasto) => gasto.monto),
    ).map(formatearDinero);
    return totales.length === 0 ? 'sin compras en este período' : totales.join(' · ');
  });
  protected readonly cuentaId = signal<string | null>(null);
  protected readonly categoriaSel = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly monedaFormulario = computed<Currency>(() => {
    const cuenta = this.cuentas().find((existente) => existente.id === this.cuentaId());
    return cuenta?.saldoInicial.currency ?? 'CRC';
  });

  protected textoMonto = '';
  protected textoFecha = hoyComoTexto();
  protected textoSubcategoria = '';
  protected textoDetalle = '';
  protected textoComercio = '';

  protected nombreDeCuenta(cuentaId: string): string {
    const cuenta = this.cuentas().find((existente) => existente.id === cuentaId);
    return cuenta === undefined ? cuentaId : cuenta.nombre;
  }

  protected fechaDe(gasto: GastoMemoria): string {
    return formatearFecha(gasto.fecha);
  }

  protected montoDe(gasto: GastoMemoria): string {
    return formatearDinero(gasto.monto);
  }

  protected comprasDe(nombre: string): readonly GastoMemoria[] {
    return this.ordenados().filter((gasto) => gasto.comercio === nombre);
  }

  protected totalDeComercio(nombre: string): string {
    const totales = totalDeGastosPorMoneda(
      this.comprasDe(nombre).map((gasto) => gasto.monto),
    ).map(formatearDinero);
    return totales.join(' · ');
  }

  protected seleccionarCuenta(id: string): void {
    this.cuentaId.set(id);
    this.aviso.set(null);
  }

  protected seleccionarCategoria(nombre: string): void {
    this.categoriaSel.set(nombre);
    this.aviso.set(null);
  }

  protected seleccionarComercio(nombre: string): void {
    this.comercioSel.set(nombre);
    this.verTodoComercio.set(false);
    this.aviso.set(null);
  }

  protected alternarTodo(): void {
    this.verTodoComercio.set(!this.verTodoComercio());
  }

  protected volver(): void {
    this.comercioSel.set(null);
    this.verTodoComercio.set(false);
  }

  protected guardar(): void {
    const cuenta = this.cuentas().find((existente) => existente.id === this.cuentaId());
    if (cuenta === undefined) {
      this.aviso.set('Selecciona la cuenta que paga el gasto.');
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
    const categoria = this.categoriaSel();
    if (categoria === null) {
      this.aviso.set('Selecciona la categoría del gasto.');
      return;
    }
    const fecha = fechaDelInput(this.textoFecha);
    if (fecha === null) {
      this.aviso.set('La fecha del gasto no es válida.');
      return;
    }
    try {
      const gasto = crearGasto(
        nuevaId('gasto'),
        crearMoneda(cuenta.saldoInicial.currency, monto),
        cuenta.id,
        fecha,
        categoria,
        textoOpcional(this.textoSubcategoria),
        textoOpcional(this.textoDetalle),
        textoOpcional(this.textoComercio),
        Date.now(),
      );
      agregarGastos([
        Object.freeze({
          id: gasto.id,
          cuentaId: gasto.cuentaId,
          monto: gasto.monto,
          fecha: gasto.fecha,
          categoria: gasto.categoria,
          ...(gasto.subcategoria !== undefined ? { subcategoria: gasto.subcategoria } : {}),
          ...(gasto.detalle !== undefined ? { detalle: gasto.detalle } : {}),
          ...(gasto.comercio !== undefined ? { comercio: gasto.comercio } : {}),
        }),
      ]);
      this.textoMonto = '';
      this.textoSubcategoria = '';
      this.textoDetalle = '';
      this.textoComercio = '';
      this.aviso.set(null);
    } catch {
      this.aviso.set('El gasto no se pudo registrar: revisa los campos.');
    }
  }
}