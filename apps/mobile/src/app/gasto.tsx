import { useCallback, useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import type { DateTimePickerChangeEvent } from '@react-native-community/datetimepicker';
import type { Currency } from '@saldo-disponible/domain';
import { crearGasto, crearMoneda } from '@saldo-disponible/domain';
import type { Categoria, Cuenta, Registro, Subcategoria } from '@saldo-disponible/storage';
import { LIBRO_ID, nuevaId, ahoraEnMs, store } from '@/storage';
import { parsearMonto } from '@/dinero';
import { sembrarCatalogoDefault } from '@/semillas';
import { Aviso, Boton, CampoTexto, Formulario, Pantalla, Titulo, Texto } from '@/ui/primitivas';
import { ESPACIADO } from '@saldo-disponible/design-tokens';

const AVISO_CORRECCION_MONTO =
  'Estás corrigiendo el monto de un gasto ya registrado. La edición está pensada para corregir errores con datos reales: si cambias números para "mejorar" el historial, los insights de gasto y las comparativas se contaminarían. Si es una corrección real de tus datos, guarda con confianza.';

function textoDeMontoOriginal(amount: number, moneda: Currency): string {
  if (moneda === 'USD') {
    return (amount / 100).toFixed(2);
  }
  return String(amount);
}

function textoOpcional(entrada: string): string | undefined {
  const limpio = entrada.trim();
  return limpio === '' ? undefined : limpio;
}

export default function Gasto() {
  const parametros = useLocalSearchParams();
  const id = typeof parametros['id'] === 'string' ? parametros['id'] : undefined;
  const editando = id !== undefined;

  const [cuentas, setCuentas] = useState<readonly Cuenta[]>([]);
  const [categorias, setCategorias] = useState<readonly Categoria[]>([]);
  const [subcategorias, setSubcategorias] = useState<readonly Subcategoria[]>([]);
  const [cuentaId, setCuentaId] = useState<string | null>(null);
  const [categoria, setCategoria] = useState<string | null>(null);
  const [textoMonto, setTextoMonto] = useState('');
  const [montoOriginal, setMontoOriginal] = useState<number | null>(null);
  const [textoSubcategoria, setTextoSubcategoria] = useState('');
  const [textoDetalle, setTextoDetalle] = useState('');
  const [textoComercio, setTextoComercio] = useState('');
  const [fecha, setFecha] = useState(() => new Date());
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(editando);

  const cambiarFecha = useCallback(
    (_evento: DateTimePickerChangeEvent, fechaNueva: Date) => {
      setFecha(fechaNueva);
    },
    [],
  );

  useEffect(() => {
    void (async () => {
      try {
        const [listaCuentas, listaCategorias, listaSubcategorias] = await Promise.all([
          store.obtenerCuentasPorLibro(LIBRO_ID),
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
        setCuentas(listaCuentas);
        setCuentaId(listaCuentas[0]?.id ?? null);
        if (editando && id !== undefined) {
          const todos = await store.obtenerPorLibro(LIBRO_ID);
          const registro: Registro | undefined = todos.find(
            (existente) => existente.id === id && existente.tipoDeMovimiento === 'gasto',
          );
          if (registro === undefined) {
            setError('El gasto que intentas corregir ya no está en este dispositivo.');
          } else {
            setCuentaId(registro.cuentaId);
            setTextoMonto(textoDeMontoOriginal(registro.monto, registro.moneda));
            setFecha(new Date(registro.fecha));
            setCategoria(registro.categoria ?? null);
            setTextoSubcategoria(registro.subcategoria ?? '');
            setTextoDetalle(registro.detalle ?? '');
            setTextoComercio(registro.comercio ?? '');
            setMontoOriginal(registro.monto);
          }
        }
        setCargando(false);
      } catch {
        setError(
          editando
            ? 'No pudimos leer el gasto que intentas corregir. Inténtalo de nuevo.'
            : 'No pudimos leer tus cuentas de este dispositivo. Inténtalo de nuevo al abrir la app.',
        );
        setCargando(false);
      }
    })();
  }, [editando, id]);

  const cuenta = cuentas.find((existente) => existente.id === cuentaId);
  const montoActual = cuenta === undefined ? null : parsearMonto(textoMonto, cuenta.moneda);
  const montoModificado = editando && montoActual !== null && montoActual !== montoOriginal;

  const categoriaCatalogo = categorias.find((existente) => existente.nombre === categoria);
  const subcategoriasDeCategoria = subcategorias.filter(
    (existente) => existente.categoriaId === categoriaCatalogo?.id,
  );
  const subcategoriaFueraDeCatalogo =
    textoSubcategoria.trim() !== '' &&
    !subcategoriasDeCategoria.some((existente) => existente.nombre === textoSubcategoria);

  function alternarSubcategoria(nombre: string): void {
    setTextoSubcategoria(textoSubcategoria === nombre ? '' : nombre);
  }

  async function guardar() {
    if (cuenta === undefined) {
      setError('Selecciona la cuenta que paga el gasto.');
      return;
    }
    const monto = parsearMonto(textoMonto, cuenta.moneda);
    if (monto === null) {
      setError(
        cuenta.moneda === 'CRC'
          ? 'El monto debe ser un entero de colones mayor que cero.'
          : 'El monto debe ser un monto válido en dólares mayor que cero.',
      );
      return;
    }
    if (categoria === null) {
      setError('Selecciona la categoría del gasto.');
      return;
    }
    try {
      const gastoId = editando && id !== undefined ? id : nuevaId();
      const gasto = crearGasto(
        gastoId,
        crearMoneda(cuenta.moneda, monto),
        cuenta.id,
        fecha,
        categoria,
        textoOpcional(textoSubcategoria),
        textoOpcional(textoDetalle),
        textoOpcional(textoComercio),
        ahoraEnMs(),
      );
      await store.guardar({
        id: gasto.id,
        libroId: LIBRO_ID,
        moneda: gasto.monto.currency,
        monto: gasto.monto.amount,
        tipoDeMovimiento: 'gasto',
        fecha: gasto.fecha,
        cuentaId: gasto.cuentaId,
        categoria: gasto.categoria,
        ...(gasto.subcategoria !== undefined ? { subcategoria: gasto.subcategoria } : {}),
        ...(gasto.detalle !== undefined ? { detalle: gasto.detalle } : {}),
        ...(gasto.comercio !== undefined ? { comercio: gasto.comercio } : {}),
        actualizadoEn: gasto.actualizadoEn,
      });
      router.back();
    } catch {
      setError('No pudimos guardar el gasto en este dispositivo. Inténtalo de nuevo.');
    }
  }

  return (
    <Pantalla>
      <Titulo>{editando ? 'Editar gasto' : 'Nuevo gasto'}</Titulo>
      {cargando && <Texto muted>Cargando tus datos…</Texto>}
      {error !== null && <Aviso>{error}</Aviso>}
      {montoModificado && <Aviso>{AVISO_CORRECCION_MONTO}</Aviso>}
      <Formulario>
        <Texto muted>Cuenta que paga el gasto</Texto>
        <View style={{ gap: ESPACIADO.xs }}>
          {cuentas.map((cuentaDisponible) => (
            <Boton
              key={cuentaDisponible.id}
              onPress={() => setCuentaId(cuentaDisponible.id)}
              variante={cuentaDisponible.id === cuentaId ? 'primario' : 'secundario'}
            >
              {cuentaDisponible.nombre}
            </Boton>
          ))}
        </View>
        <CampoTexto
          placeholder={cuenta?.moneda === 'CRC' ? 'Monto en colones' : 'Monto en dólares'}
          value={textoMonto}
          onChangeText={setTextoMonto}
          keyboardType="default"
        />
        <Texto muted>Categoría del gasto</Texto>
        <View style={{ gap: ESPACIADO.xs }}>
          {categorias.map((categoriaDisponible) => (
            <Boton
              key={categoriaDisponible.id}
              onPress={() => setCategoria(categoriaDisponible.nombre)}
              variante={categoriaDisponible.nombre === categoria ? 'primario' : 'secundario'}
            >
              {categoriaDisponible.nombre}
            </Boton>
          ))}
        </View>
        {categoria !== null && (
          <>
            <Texto muted>Subcategoría (opcional)</Texto>
            <View style={{ gap: ESPACIADO.xs }}>
              {subcategoriasDeCategoria.map((subcategoriaDisponible) => (
                <Boton
                  key={subcategoriaDisponible.id}
                  onPress={() => alternarSubcategoria(subcategoriaDisponible.nombre)}
                  variante={subcategoriaDisponible.nombre === textoSubcategoria ? 'primario' : 'secundario'}
                >
                  {subcategoriaDisponible.nombre}
                </Boton>
              ))}
              {subcategoriaFueraDeCatalogo && (
                <Boton onPress={() => setTextoSubcategoria('')} variante="primario">
                  {textoSubcategoria}
                </Boton>
              )}
            </View>
          </>
        )}
        <CampoTexto
          placeholder="Detalle (opcional)"
          value={textoDetalle}
          onChangeText={setTextoDetalle}
          keyboardType="default"
        />
        <CampoTexto
          placeholder="Comercio o establecimiento (opcional)"
          value={textoComercio}
          onChangeText={setTextoComercio}
          keyboardType="default"
        />
        <Texto muted>Fecha del gasto</Texto>
        <DateTimePicker
          mode="date"
          value={fecha}
          onValueChange={cambiarFecha}
        />
        <Boton onPress={() => void guardar()}>Guardar gasto</Boton>
      </Formulario>
    </Pantalla>
  );
}