import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { CATEGORIAS_DEFAULT, crearGasto, crearMoneda } from '@saldo-disponible/domain';
import type { Cuenta } from '@saldo-disponible/storage';
import { LIBRO_ID, nuevaId, ahoraEnMs, store } from '@/storage';
import { parsearMonto } from '@/dinero';
import { Aviso, Boton, CampoTexto, Formulario, Pantalla, Titulo, Texto } from '@/ui/primitivas';
import { ESPACIADO } from '@saldo-disponible/design-tokens';

function textoOpcional(entrada: string): string | undefined {
  const limpio = entrada.trim();
  return limpio === '' ? undefined : limpio;
}

export default function Gasto() {
  const [cuentas, setCuentas] = useState<readonly Cuenta[]>([]);
  const [cuentaId, setCuentaId] = useState<string | null>(null);
  const [categoria, setCategoria] = useState<string | null>(null);
  const [textoMonto, setTextoMonto] = useState('');
  const [textoSubcategoria, setTextoSubcategoria] = useState('');
  const [textoDetalle, setTextoDetalle] = useState('');
  const [textoComercio, setTextoComercio] = useState('');
  const [fecha, setFecha] = useState(() => new Date());
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    store
      .obtenerCuentasPorLibro(LIBRO_ID)
      .then((lista) => {
        setCuentas(lista);
        setCuentaId(lista[0]?.id ?? null);
        setCargando(false);
      })
      .catch(() => {
        setError('No pudimos leer tus cuentas de este dispositivo. Inténtalo de nuevo al abrir la app.');
        setCargando(false);
      });
  }, []);

  const cuenta = cuentas.find((existente) => existente.id === cuentaId);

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
      const gasto = crearGasto(
        nuevaId(),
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
      <Titulo>Nuevo gasto</Titulo>
      {cargando && <Texto muted>Cargando tus cuentas…</Texto>}
      {error !== null && <Aviso>{error}</Aviso>}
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
          {CATEGORIAS_DEFAULT.map((nombreCategoria) => (
            <Boton
              key={nombreCategoria}
              onPress={() => setCategoria(nombreCategoria)}
              variante={nombreCategoria === categoria ? 'primario' : 'secundario'}
            >
              {nombreCategoria}
            </Boton>
          ))}
        </View>
        <CampoTexto
          placeholder="Subcategoría (opcional)"
          value={textoSubcategoria}
          onChangeText={setTextoSubcategoria}
          keyboardType="default"
        />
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
          onChange={(_evento, fechaNueva) => {
            if (fechaNueva !== undefined) {
              setFecha(fechaNueva);
            }
          }}
        />
        <Boton onPress={() => void guardar()}>Guardar gasto</Boton>
      </Formulario>
    </Pantalla>
  );
}