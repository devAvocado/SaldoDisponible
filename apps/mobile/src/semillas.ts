import { CATEGORIAS_DEFAULT } from '@saldo-disponible/domain';
import type { LocalStore } from '@saldo-disponible/storage';
import { nuevaId, ahoraEnMs } from '@/storage';

export async function sembrarCatalogoDefault(store: LocalStore, libroId: string): Promise<void> {
  const categorias = await store.obtenerCategoriasPorLibro(libroId);
  if (categorias.length > 0) {
    return;
  }
  const ahora = ahoraEnMs();
  for (const nombre of CATEGORIAS_DEFAULT) {
    await store.guardarCategoria({
      id: nuevaId(),
      libroId,
      nombre,
      actualizadoEn: ahora,
    });
  }
}