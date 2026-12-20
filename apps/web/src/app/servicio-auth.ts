import { Injectable } from '@angular/core';
import { crearServicioAuth } from '@saldo-disponible/auth';
import type { ServicioAutenticacion } from '@saldo-disponible/auth';
import { environment } from '../environments/environment';

@Injectable({ providedIn: 'root' })
export class ServicioAuth {
  readonly servicio: ServicioAutenticacion | null =
    environment.supabaseUrl && environment.supabaseAnonKey
      ? crearServicioAuth({ url: environment.supabaseUrl, anonKey: environment.supabaseAnonKey })
      : null;
}