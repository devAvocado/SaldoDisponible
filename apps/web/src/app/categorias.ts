import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ServicioDatos } from './servicio-datos';
import type { CategoriaMemoria, ResultadoEscritura, SubcategoriaMemoria } from './servicio-datos';

interface Edicion {
  readonly tipo: 'categoria' | 'subcategoria';
  readonly id?: string;
  readonly categoriaId?: string;
  readonly texto: string;
}

@Component({
  selector: 'app-categorias',
  imports: [FormsModule],
  templateUrl: './categorias.html',
  styleUrl: './categorias.css',
})
export class Categorias {
  protected readonly servicio = inject(ServicioDatos);
  protected readonly categorias = this.servicio.categorias;
  protected readonly subcategorias = this.servicio.subcategorias;
  protected readonly edicion = signal<Edicion | null>(null);
  protected readonly error = signal<string | null>(null);

  protected subcategoriasDe(categoriaId: string): SubcategoriaMemoria[] {
    return this.subcategorias().filter((sub) => sub.categoriaId === categoriaId);
  }

  protected nombreCategoriaDe(categoriaId: string): string | null {
    const existente = this.categorias().find((categoria) => categoria.id === categoriaId);
    return existente === undefined ? null : existente.nombre;
  }

  protected etiquetaDeEdicion(): string | null {
    const actual = this.edicion();
    if (actual === null) {
      return null;
    }
    if (actual.tipo === 'categoria') {
      return actual.id === undefined ? 'Nueva categoría' : `Editar categoría «${actual.texto}»`;
    }
    const nombreCategoria = actual.categoriaId === undefined ? null : this.nombreCategoriaDe(actual.categoriaId);
    if (actual.id === undefined) {
      return nombreCategoria === null ? 'Nueva subcategoría' : `Nueva subcategoría de «${nombreCategoria}»`;
    }
    return `Editar subcategoría «${actual.texto}»`;
  }

  protected nuevaCategoria(): void {
    this.edicion.set({ tipo: 'categoria', texto: '' });
    this.error.set(null);
  }

  protected nuevaSubcategoriaDe(categoria: CategoriaMemoria): void {
    this.edicion.set({ tipo: 'subcategoria', categoriaId: categoria.id, texto: '' });
    this.error.set(null);
  }

  protected editarCategoria(categoria: CategoriaMemoria): void {
    this.edicion.set({ tipo: 'categoria', id: categoria.id, texto: categoria.nombre });
    this.error.set(null);
  }

  protected editarSubcategoria(sub: SubcategoriaMemoria): void {
    this.edicion.set({ tipo: 'subcategoria', id: sub.id, categoriaId: sub.categoriaId, texto: sub.nombre });
    this.error.set(null);
  }

  protected cambiarTexto(texto: string): void {
    const actual = this.edicion();
    if (actual !== null) {
      this.edicion.set({ ...actual, texto });
    }
  }

  protected cancelarEdicion(): void {
    this.edicion.set(null);
    this.error.set(null);
  }

  protected async guardar(): Promise<void> {
    const actual = this.edicion();
    if (actual === null) {
      return;
    }
    const texto = actual.texto.trim();
    if (texto === '') {
      this.error.set('El nombre no puede estar vacío ni solo con espacios.');
      return;
    }
    const ahora = Date.now();
    const id = actual.id ?? this.servicio.nuevaId(actual.tipo);
    let resultado: ResultadoEscritura;
    if (actual.tipo === 'categoria') {
      resultado = await this.servicio.guardarCategoria({ id, nombre: texto, actualizadoEn: ahora });
    } else {
      if (actual.categoriaId === undefined) {
        this.error.set('La subcategoría debe pertenecer a una categoría.');
        return;
      }
      resultado = await this.servicio.guardarSubcategoria({
        id,
        categoriaId: actual.categoriaId,
        nombre: texto,
        actualizadoEn: ahora,
      });
    }
    if (resultado.tipo === 'exitoso') {
      this.edicion.set(null);
      this.error.set(null);
    } else {
      this.error.set(resultado.mensaje);
    }
  }

  protected async eliminarCategoria(categoria: CategoriaMemoria): Promise<void> {
    for (const sub of this.subcategoriasDe(categoria.id)) {
      await this.servicio.eliminarSubcategoria(sub.id);
    }
    const resultado = await this.servicio.eliminarCategoria(categoria.id);
    if (resultado.tipo === 'exitoso') {
      const actual = this.edicion();
      if (actual !== null && (actual.id === categoria.id || actual.categoriaId === categoria.id)) {
        this.edicion.set(null);
      }
      this.error.set(null);
    } else {
      this.error.set(resultado.mensaje);
    }
  }

  protected async eliminarSubcategoria(sub: SubcategoriaMemoria): Promise<void> {
    const resultado = await this.servicio.eliminarSubcategoria(sub.id);
    if (resultado.tipo === 'exitoso') {
      const actual = this.edicion();
      if (actual !== null && actual.tipo === 'subcategoria' && actual.id === sub.id) {
        this.edicion.set(null);
      }
      this.error.set(null);
    } else {
      this.error.set(resultado.mensaje);
    }
  }
}