import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { crearCuenta, crearMoneda, crearTarjeta } from '@saldo-disponible/domain';
import type { Currency, Money, TipoDeTarjeta } from '@saldo-disponible/domain';
import { ServicioDatos } from './servicio-datos';
import type { ResultadoEscritura, TarjetaMemoria } from './servicio-datos';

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
  protected readonly cuentas = this.servicio.cuentas;
  protected readonly dias = DIAS_DE_CORTE;
  protected readonly textoApoyoCorte = TEXTO_APOYO_CORTE;
  protected readonly tipo = signal<TipoDeTarjeta>('credito');
  protected readonly moneda = signal<Currency>('CRC');
  protected readonly cuentaId = signal<string | null>(null);
  protected readonly editandoId = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);

  protected nombre = '';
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

  protected etiquetaDe(tarjeta: TarjetaMemoria): string {
    const partes = [
      tarjeta.tipo === 'credito' ? 'Crédito' : 'Débito',
      `corte el día ${tarjeta.diaDeCorte}`,
    ];
    if (tarjeta.limite !== null) {
      partes.push(`límite: ${formatearDinero(crearMoneda(tarjeta.moneda, tarjeta.limite))}`);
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
    this.textoLimite = tarjeta.limite === null ? '' : textoDeLimite(tarjeta.limite, tarjeta.moneda);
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
    const tarjeta = crearTarjeta(
      this.editandoId() ?? this.servicio.nuevaId('tarjeta'),
      this.nombre.trim(),
      this.tipo(),
      this.moneda(),
      Number(this.textoDia),
      this.tipo() === 'credito' && limite !== null ? crearMoneda(this.moneda(), limite) : undefined,
      this.tipo() === 'credito' && gracia !== null ? gracia : undefined,
      cuentaIdFinal ?? undefined,
      actualizadoEn,
    );
    let resultado: ResultadoEscritura;
    try {
      resultado = await this.servicio.guardarTarjeta({
        id: tarjeta.id,
        nombre: tarjeta.nombre,
        tipo: tarjeta.tipo,
        moneda: tarjeta.moneda,
        diaDeCorte: tarjeta.diaDeCorte,
        limite: tarjeta.limiteCredito?.amount ?? null,
        diasDeGracia: tarjeta.diasDeGracia ?? null,
        cuentaId: tarjeta.cuentaId ?? null,
        actualizadoEn: tarjeta.actualizadoEn,
      });
    } catch {
      this.aviso.set('La tarjeta no se pudo guardar: revisa los campos.');
      return;
    }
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
    this.textoLimite = '';
    this.textoGracia = '';
    this.textoDia = '15';
    this.textoNombreCuentaNueva = '';
    this.cuentaId.set(null);
    this.tipo.set('credito');
    this.moneda.set('CRC');
  }
}
