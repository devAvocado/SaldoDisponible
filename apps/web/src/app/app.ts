import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { saludoDesdeDominio } from '@saldo-disponible/domain';
import type { EstadoSesion, MensajeApoyo } from '@saldo-disponible/auth';
import { ServicioAuth } from './servicio-auth';
import { ServicioDatos } from './servicio-datos';
import { Cuentas } from './cuentas';
import { Ingresos } from './ingresos';
import { Gastos } from './gastos';
import { Categorias } from './categorias';
import { Tarjetas } from './tarjetas';

@Component({
  imports: [FormsModule, Cuentas, Ingresos, Gastos, Categorias, Tarjetas],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  protected readonly servicio = inject(ServicioAuth).servicio;
  protected readonly datos = inject(ServicioDatos);
  protected readonly sinBackend = this.datos.sinBackend;
  protected readonly avisoCarga = this.datos.avisoCarga;
  protected readonly saludo = saludoDesdeDominio();
  protected readonly estado = signal<EstadoSesion>('sinSesion');
  protected readonly correoActivo = signal<string | null>(null);
  protected readonly aviso = signal<MensajeApoyo | null>(null);
  protected readonly pendienteConfirmacion = signal<string | null>(null);
  protected readonly procesando = signal(false);
  protected correo = '';
  protected contrasena = '';

  private desuscribirSesion: (() => void) | null = null;

  ngOnInit(): void {
    this.desuscribirSesion =
      this.servicio?.observarSesion((estado) => {
        this.estado.set(estado);
        if (estado === 'sinSesion') {
          this.correoActivo.set(null);
        }
      }) ?? null;
    this.servicio?.iniciarRefrescoAutomatico();
    void this.datos.iniciar();
  }

  ngOnDestroy(): void {
    this.desuscribirSesion?.();
  }

  protected async autenticar(metodo: 'registrar' | 'iniciarSesion'): Promise<void> {
    const servicio = this.servicio;
    if (!servicio) {
      return;
    }
    this.procesando.set(true);
    this.aviso.set(null);
    this.pendienteConfirmacion.set(null);
    const respuesta =
      metodo === 'registrar'
        ? await servicio.registrar(this.correo, this.contrasena)
        : await servicio.iniciarSesion(this.correo, this.contrasena);
    this.procesando.set(false);
    if (respuesta.tipo === 'logueado') {
      this.correoActivo.set(respuesta.correo);
      this.correo = '';
      this.contrasena = '';
    } else if (respuesta.tipo === 'pendienteConfirmacion') {
      this.pendienteConfirmacion.set(respuesta.correo);
    } else {
      this.aviso.set(respuesta.mensaje);
    }
  }

  protected async cerrarSesion(): Promise<void> {
    await this.servicio?.cerrarSesion();
    this.correoActivo.set(null);
    this.aviso.set(null);
    this.pendienteConfirmacion.set(null);
    this.correo = '';
    this.contrasena = '';
  }
}
