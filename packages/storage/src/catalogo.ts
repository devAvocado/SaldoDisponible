export interface Categoria {
  readonly id: string;
  readonly libroId: string;
  readonly nombre: string;
  readonly actualizadoEn: number;
}

export interface Subcategoria {
  readonly id: string;
  readonly libroId: string;
  readonly categoriaId: string;
  readonly nombre: string;
  readonly actualizadoEn: number;
}