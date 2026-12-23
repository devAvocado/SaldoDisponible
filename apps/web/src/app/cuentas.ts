import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { crearCuenta, crearMoneda, estimacionAnual, saldosPorMoneda } from '@saldo-disponible/domain';
import type { Cuenta, Currency, Money } from '@saldo-disponible/domain';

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

let contador = 0;

function nuevaId(): string {
  contador += 1;
  return `cuenta-${Date.now().toString(36)}-${contador}`;
}

@Component({
  imports: [FormsModule],
  selector: 'app-cuentas',
  styleUrl: './cuentas.css',
  templateUrl: './cuentas.html',
})
export class Cuentas {
  protected readonly cuentas = signal<readonly Cuenta[]>([]);
  protected readonly totales = computed(() => saldosPorMoneda(this.cuentas()).map(formatearDinero));

  protected nombre = '';
  protected textoSaldo = '';
  protected textoTasa = '';
  protected textoMontoMinimo = '';
  protected moneda: Currency = 'CRC';
  protected readonly editandoId = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);

  protected readonly estimacionFormulario = computed<string | null>(() => {
    const saldo = parsearMonto(this.textoSaldo, this.moneda);
    const textoTasa = this.textoTasa.trim();
    const tasa = textoTasa === '' ? undefined : Number(textoTasa);
    if (saldo === null || tasa === undefined || !Number.isFinite(tasa) || tasa < 0) {
      return null;
    }
    return formatearDinero(estimacionAnual(crearMoneda(this.moneda, saldo), tasa));
  });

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

  protected guardar(): void {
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
    try {
      const cuenta = crearCuenta(
        this.editandoId() ?? nuevaId(),
        this.nombre.trim(),
        crearMoneda(this.moneda, saldo),
        tasa,
        minimo === null ? undefined : crearMoneda(this.moneda, minimo),
        Date.now(),
      );
      const actual = this.cuentas();
      const indice = actual.findIndex((existente) => existente.id === cuenta.id);
      if (indice === -1) {
        this.cuentas.set([...actual, cuenta]);
      } else {
        const copia = [...actual];
        copia[indice] = cuenta;
        this.cuentas.set(copia);
      }
      this.nueva();
    } catch {
      this.aviso.set('La cuenta no se pudo crear: revisa los campos.');
    }
  }

  protected eliminar(id: string | null): void {
    if (id === null) {
      return;
    }
    this.cuentas.set(this.cuentas().filter((cuenta) => cuenta.id !== id));
    this.nueva();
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