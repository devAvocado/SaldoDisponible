import { Component, signal } from '@angular/core';
import { saludoDesdeDominio } from '@saldo-disponible/domain';

@Component({
  imports: [],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  protected readonly title = signal('web');
  protected readonly saludo = saludoDesdeDominio();
}
