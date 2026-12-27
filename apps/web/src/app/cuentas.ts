import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { crearCuenta, crearMoneda, estimacionAnual, saldosPorMoneda } from '@saldo-disponible/domain';
import type { Cuenta, Currency, Money } from '@saldo-disponible/domain';
import { ServicioDatos } from './servicio-datos';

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

@Component({
  imports: [FormsModule],
  selector: 'app-cuentas',
  styleUrl: './cuentas.css',
  templateUrl: './cuentas.html',
})
export class Cuentas {
  protected readonly servicio = inject(ServicioDatos);
  protected readonly cuentas = this.servicio.cuentas;
  protected readonly totales = computed(() => saldosPorMoneda(this.cuentas()).map(formatearDinero));

  protected nombre = '';
  protected textoSaldo = '';
  protected textoTasa = '';
  protected textoMontoMinimo = '';
  protected moneda: Currency = 'CRC';
  protected readonly editandoId = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);

  protected estimacionFormulario(): string | null {
    const saldo = parsearMonto(this.textoSaldo, this.moneda);
    const textoTasa = this.textoTasa.trim();
    const tasa = textoTasa === '' ? undefined : Number(textoTasa);
    if (saldo === null || tasa === undefined || !Number.isFinite(tasa) || tasa < 0) {
      return null;
    }
    return formatearDinero(estimacionAnual(crearMoneda(this.moneda, saldo), tasa));
  }

  protected seleccionarMoneda(moneda: Currency): void {
    this.moneda = moneda;
  }

  protected editar(cuenta: Cuenta): void {
    this.editandoId.set(cuenta.id);
    this.aviso.set(null);
    this.nombre = cuenta.nombre;
    const moneda = cuenta.saldoInicial.currency;
    this.textoSaldo =
      moneda === 'CRC'
        ? String(cuenta.saldoInicial.amount)
        : String(cuenta.saldoInicial.amount / 100);
    this.textoTasa = cuenta.tasaAnualPorCiento === undefined ? '' : String(cuenta.tasaAnualPorCiento);
    this.textoMontoMinimo = cuenta.montoMinimo === undefined ? '' : String(cuenta.montoMinimo.amount);
    this.moneda = moneda;
  }

  protected nueva(): void {
    this.editandoId.set(null);
    this.aviso.set(null);
    this.nombre = '';
    this.textoSaldo = '';
    this.textoTasa = '';
    this.textoMontoMinimo = '';
    this.moneda = 'CRC';
  }

  protected async guardar(): Promise<void> {
    if (this.nombre.trim() === '') {
      this.aviso.set('La cuenta necesita un nombre.');
      return;
    }
    const saldo = parsearMonto(this.textoSaldo, this.moneda);
    if (saldo === null) {
      this.aviso.set(
        this.moneda === 'CRC'
          ? 'El saldo inicial debe ser un entero de colones mayor o igual a cero.'
          : 'El saldo inicial debe ser un monto válido en dólares mayor o igual a cero.',
      );
      return;
    }
    const textoMinimo = this.textoMontoMinimo.trim();
    const minimo = textoMinimo === '' ? null : parsearMonto(this.textoMontoMinimo, this.moneda);
    if (textoMinimo !== '' && minimo === null) {
      this.aviso.set('El monto mínimo debe ser un monto válido mayor o igual a cero.');
      return;
    }
    const textoTasa = this.textoTasa.trim();
    const tasa = textoTasa === '' ? undefined : Number(textoTasa);
    if (textoTasa !== '' && (tasa === undefined || !Number.isFinite(tasa) || tasa < 0)) {
      this.aviso.set('La tasa anual debe ser un número mayor o igual a cero.');
      return;
    }
    let cuenta: Cuenta;
    try {
      cuenta = crearCuenta(
        this.editandoId() ?? this.servicio.nuevaId('cuenta'),
        this.nombre.trim(),
        crearMoneda(this.moneda, saldo),
        tasa,
        minimo === null ? undefined : crearMoneda(this.moneda, minimo),
        Date.now(),
      );
    } catch {
      this.aviso.set('La cuenta no se pudo crear: revisa los campos.');
      return;
    }
    const resultado = await this.servicio.guardarCuenta(cuenta);
    if (resultado.tipo === 'exitoso') {
      this.nueva();
    } else {
      this.aviso.set(resultado.mensaje);
    }
  }

  protected async eliminar(id: string | null): Promise<void> {
    if (id === null) {
      return;
    }
    const resultado = await this.servicio.eliminarCuenta(id);
    if (resultado.tipo === 'exitoso') {
      this.nueva();
    } else {
      this.aviso.set(resultado.mensaje);
    }
  }

  protected saldoDe(cuenta: Cuenta): string {
    return formatearDinero(cuenta.saldoInicial);
  }

  protected minimoDe(cuenta: Cuenta): string {
    return formatearDinero(cuenta.montoMinimo!);
  }

  protected estimacionDe(cuenta: Cuenta): string {
    return formatearDinero(estimacionAnual(cuenta.saldoInicial, cuenta.tasaAnualPorCiento ?? 0));
  }
}