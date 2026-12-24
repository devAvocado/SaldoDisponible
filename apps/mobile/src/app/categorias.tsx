import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { View } from 'react-native';
import type { Categoria, Subcategoria } from '@saldo-disponible/storage';
import { LIBRO_ID, nuevaId, ahoraEnMs, store } from '@/storage';
import { sembrarCatalogoDefault } from '@/semillas';
import { Aviso, Boton, CampoTexto, Pantalla, Titulo, Texto } from '@/ui/primitivas';
import { ESPACIADO } from '@saldo-disponible/design-tokens';

interface Edicion {
  readonly tipo: 'categoria' | 'subcategoria';
  readonly id?: string;
  readonly categoriaId?: string;
  readonly texto: string;
}

export default function Categorias() {
  const [categorias, setCategorias] = useState<readonly Categoria[]>([]);
  const [subcategorias, setSubcategorias] = useState<readonly Subcategoria[]>([]);
  const [edicion, setEdicion] = useState<Edicion | null>(null);
  const [error, setError] = useState<string | null>(null);

  const recargar = useCallback(async () => {
    try {
      const [listaCategorias, listaSubcategorias] = await Promise.all([
        store.obtenerCategoriasPorLibro(LIBRO_ID),
        store.obtenerSubcategoriasPorLibro(LIBRO_ID),
      ]);
      if (listaCategorias.length === 0) {
        await sembrarCatalogoDefault(store, LIBRO_ID);
        setCategorias(await store.obtenerCategoriasPorLibro(LIBRO_ID));
      } else {
        setCategorias(listaCategorias);
      }
      setSubcategorias(listaSubcategorias);
      setError(null);
    } catch {
      setError('No pudimos leer tus categorías de este dispositivo. Inténtalo de nuevo al abrir la app.');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void recargar();
    }, [recargar]),
  );

  function abrirEdicionCategoria(categoria: Categoria | null): void {
    setEdicion(
      categoria === null
        ? { tipo: 'categoria', texto: '' }
        : { tipo: 'categoria', id: categoria.id, texto: categoria.nombre },
    );
    setError(null);
  }

  function abrirEdicionSubcategoria(categoria: Categoria, subcategoria: Subcategoria | null): void {
    setEdicion(
      subcategoria === null
        ? { tipo: 'subcategoria', categoriaId: categoria.id, texto: '' }
        : {
            tipo: 'subcategoria',
            id: subcategoria.id,
            categoriaId: categoria.id,
            texto: subcategoria.nombre,
          },
    );
    setError(null);
  }

  async function guardarEdicion(): Promise<void> {
    if (edicion === null) {
      return;
    }
    const nombre = edicion.texto.trim();
    if (nombre === '') {
      setError('El nombre no puede estar vacío.');
      return;
    }
    try {
      const actualizadoEn = ahoraEnMs();
      if (edicion.tipo === 'categoria') {
        await store.guardarCategoria({
          id: edicion.id ?? nuevaId(),
          libroId: LIBRO_ID,
          nombre,
          actualizadoEn,
        });
      } else {
        if (edicion.categoriaId === undefined) {
          setError('La subcategoría debe pertenecer a una categoría.');
          return;
        }
        await store.guardarSubcategoria({
          id: edicion.id ?? nuevaId(),
          libroId: LIBRO_ID,
          categoriaId: edicion.categoriaId,
          nombre,
          actualizadoEn,
        });
      }
      setEdicion(null);
      await recargar();
    } catch {
      setError('No pudimos guardar tus categorías en este dispositivo. Inténtalo de nuevo.');
    }
  }

  async function eliminarCategoria(categoria: Categoria): Promise<void> {
    try {
      for (const subcategoria of subcategorias.filter(
        (existente) => existente.categoriaId === categoria.id,
      )) {
        await store.eliminarSubcategoria(subcategoria.id);
      }
      await store.eliminarCategoria(categoria.id);
      if (edicion !== null && (edicion.id === categoria.id || edicion.categoriaId === categoria.id)) {
        setEdicion(null);
      }
      await recargar();
    } catch {
      setError('No pudimos eliminar la categoría en este dispositivo. Inténtalo de nuevo.');
    }
  }

  async function eliminarSubcategoria(subcategoria: Subcategoria): Promise<void> {
    try {
      await store.eliminarSubcategoria(subcategoria.id);
      if (edicion?.id === subcategoria.id) {
        setEdicion(null);
      }
      await recargar();
    } catch {
      setError('No pudimos eliminar la subcategoría en este dispositivo. Inténtalo de nuevo.');
    }
  }

  const nombreCategoriaDeEdicion =
    edicion === null || edicion.categoriaId === undefined
      ? null
      : categorias.find((existente) => existente.id === edicion.categoriaId)?.nombre ?? null;

  const etiquetaDeEdicion =
    edicion === null
      ? null
      : edicion.tipo === 'categoria'
        ? edicion.id === undefined
          ? 'Nueva categoría'
          : `Editar categoría «${edicion.texto}»`
        : edicion.id === undefined
          ? nombreCategoriaDeEdicion === null
            ? 'Nueva subcategoría'
            : `Nueva subcategoría de «${nombreCategoriaDeEdicion}»`
          : `Editar subcategoría «${edicion.texto}»`;

  return (
    <Pantalla>
      <Titulo>Categorías</Titulo>
      <Texto muted>
        Renombrar o eliminar una categoría no toca tu historial: cada gasto conserva la etiqueta con la
        que se registró.
      </Texto>
      {error !== null && <Aviso>{error}</Aviso>}
      {etiquetaDeEdicion !== null && edicion !== null && (
        <View style={{ gap: ESPACIADO.xs }}>
          <Titulo>{etiquetaDeEdicion}</Titulo>
          <CampoTexto
            placeholder="Nombre"
            value={edicion.texto}
            onChangeText={(texto) => setEdicion({ ...edicion, texto })}
            keyboardType="default"
          />
          <View style={{ flexDirection: 'row', gap: ESPACIADO.md }}>
            <Boton onPress={() => void guardarEdicion()}>Guardar</Boton>
            <Boton onPress={() => setEdicion(null)} variante="secundario">
              Cancelar
            </Boton>
          </View>
        </View>
      )}
      {categorias.map((categoria) => {
        const subcategoriasDeCategoria = subcategorias.filter(
          (existente) => existente.categoriaId === categoria.id,
        );
        return (
          <View key={categoria.id} style={{ gap: ESPACIADO.xs }}>
            <Titulo>{categoria.nombre}</Titulo>
            {subcategoriasDeCategoria.length === 0 ? (
              <Texto muted>Sin subcategorías.</Texto>
            ) : (
              subcategoriasDeCategoria.map((subcategoria) => (
                <View key={subcategoria.id} style={{ gap: ESPACIADO.xs }}>
                  <Texto muted>· {subcategoria.nombre}</Texto>
                  <View style={{ flexDirection: 'row', gap: ESPACIADO.md }}>
                    <Boton
                      onPress={() => abrirEdicionSubcategoria(categoria, subcategoria)}
                      variante="secundario"
                    >
                      Editar
                    </Boton>
                    <Boton
                      onPress={() => void eliminarSubcategoria(subcategoria)}
                      variante="secundario"
                    >
                      Eliminar
                    </Boton>
                  </View>
                </View>
              ))
            )}
            <View style={{ flexDirection: 'row', gap: ESPACIADO.md }}>
              <Boton
                onPress={() => abrirEdicionSubcategoria(categoria, null)}
                variante="secundario"
              >
                Nueva subcategoría
              </Boton>
              <Boton onPress={() => abrirEdicionCategoria(categoria)} variante="secundario">
                Editar
              </Boton>
              <Boton onPress={() => void eliminarCategoria(categoria)} variante="secundario">
                Eliminar
              </Boton>
            </View>
          </View>
        );
      })}
      <Boton onPress={() => abrirEdicionCategoria(null)}>Nueva categoría</Boton>
    </Pantalla>
  );
}