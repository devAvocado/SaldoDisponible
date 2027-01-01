import { useCallback, useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import type { DateTimePickerChangeEvent } from '@react-native-community/datetimepicker';
import { crearIngresoPuntual, crearIngresoRecurrente, crearMoneda } from '@saldo-disponible/domain';
import type { Currency, Frecuencia } from '@saldo-disponible/domain';
import type { Cuenta } from '@saldo-disponible/storage';
import { LIBRO_ID, nuevaId, ahoraEnMs, store } from '@/storage';
import { parsearMonto } from '@/dinero';
import { generarIngresosVencidos } from '@/generador';
import { Aviso, Boton, CampoTexto, Formulario, Pantalla, Titulo, Texto } from '@/ui/primitivas';
import { ESPACIADO } from '@saldo-disponible/design-tokens';

const AVISO_CORRECCION_MONTO =
  'Estás corrigiendo el monto de un ingreso ya registrado. La edición está pensada para corregir errores con datos reales: si cambias números para "mejorar" el historial, los insights de gasto y las comparativas se contaminarían. Si es una corrección real de tus datos, guarda con confianza.';

function textoDeMontoOriginal(amount: number, moneda: Currency): string {
  if (moneda === 'USD') {
    return (amount / 100).toFixed(2);
  }
  return String(amount);
}

export default function Ingreso() {
  const parametros = useLocalSearchParams();
  const id = typeof parametros['id'] === 'string' ? parametros['id'] : undefined;
  const editando = id !== undefined;

  const [cuentas, setCuentas] = useState<readonly Cuenta[]>([]);
  const [cuentaId, setCuentaId] = useState<string | null>(null);
  const [textoMonto, setTextoMonto] = useState('');
  const [montoOriginal, setMontoOriginal] = useState<number | null>(null);
  const [tipoEditado, setTipoEditado] = useState<'serie' | 'registro' | null>(null);
  const [fecha, setFecha] = useState(() => new Date());
  const [recurrente, setRecurrente] = useState(false);
  const [frecuencia, setFrecuencia] = useState<Frecuencia>('mensual');
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(editando);

  const cambiarFecha = useCallback(
    (_evento: DateTimePickerChangeEvent, fechaNueva: Date) => {
      setFecha(fechaNueva);
    },
    [],
  );

  useEffect(() => {
    if (!editando) {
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
      return;
    }
    Promise.all([
      store.obtenerCuentasPorLibro(LIBRO_ID),
      store.obtenerPorLibro(LIBRO_ID),
      store.obtenerIngresosRecurrentesPorLibro(LIBRO_ID),
    ])
      .then(([lista, registros, seriesLibro]) => {
        setCuentas(lista);
        const serie = seriesLibro.find((existente) => existente.id === id);
        const registro = registros.find(
          (existente) => existente.id === id && existente.tipoDeMovimiento === 'ingreso',
        );
        if (serie !== undefined) {
          setTipoEditado('serie');
          setCuentaId(serie.cuentaId);
          setTextoMonto(textoDeMontoOriginal(serie.monto, serie.moneda));
          setFecha(new Date(serie.fechaInicio));
          setFrecuencia(serie.frecuencia);
          setMontoOriginal(serie.monto);
        } else if (registro !== undefined) {
          setTipoEditado('registro');
          setCuentaId(registro.cuentaId);
          setTextoMonto(textoDeMontoOriginal(registro.monto, registro.moneda));
          setFecha(new Date(registro.fecha));
          setMontoOriginal(registro.monto);
        } else {
          setError('El ingreso que intentas corregir ya no está en este dispositivo.');
        }
        setCargando(false);
      })
      .catch(() => {
        setError('No pudimos leer el ingreso que intentas corregir. Inténtalo de nuevo.');
        setCargando(false);
      });
  }, [editando, id]);

  const cuenta = cuentas.find((existente) => existente.id === cuentaId);
  const montoActual = cuenta === undefined ? null : parsearMonto(textoMonto, cuenta.moneda);
  const montoModificado =
    tipoEditado !== null && montoActual !== null && montoActual !== montoOriginal;

  async function guardar() {
    if (cuenta === undefined) {
      setError('Selecciona la cuenta que recibe el ingreso.');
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
    try {
      const actualizadoEn = ahoraEnMs();
      if (tipoEditado === 'serie' && id !== undefined) {
        const serie = crearIngresoRecurrente(
          id,
          crearMoneda(cuenta.moneda, monto),
          cuenta.id,
          frecuencia,
          fecha,
          actualizadoEn,
        );
        await store.guardarIngresoRecurrente({
          id: serie.id,
          libroId: LIBRO_ID,
          cuentaId: serie.cuentaId,
          monto: serie.monto.amount,
          moneda: serie.monto.currency,
          frecuencia: serie.frecuencia,
          fechaInicio: serie.fechaInicio,
          actualizadoEn: serie.actualizadoEn,
        });
        await generarIngresosVencidos(store, LIBRO_ID);
      } else if (tipoEditado === 'registro' && id !== undefined) {
        const ingreso = crearIngresoPuntual(
          id,
          crearMoneda(cuenta.moneda, monto),
          cuenta.id,
          fecha,
          actualizadoEn,
        );
        await store.guardar({
          id: ingreso.id,
          libroId: LIBRO_ID,
          moneda: ingreso.monto.currency,
          monto: ingreso.monto.amount,
          tipoDeMovimiento: 'ingreso',
          fecha: ingreso.fecha,
          cuentaId: ingreso.cuentaId,
          actualizadoEn: ingreso.actualizadoEn,
        });
      } else if (recurrente) {
        const serie = crearIngresoRecurrente(
          nuevaId(),
          crearMoneda(cuenta.moneda, monto),
          cuenta.id,
          frecuencia,
          fecha,
          actualizadoEn,
        );
        await store.guardarIngresoRecurrente({
          id: serie.id,
          libroId: LIBRO_ID,
          cuentaId: serie.cuentaId,
          monto: serie.monto.amount,
          moneda: serie.monto.currency,
          frecuencia: serie.frecuencia,
          fechaInicio: serie.fechaInicio,
          actualizadoEn: serie.actualizadoEn,
        });
        await generarIngresosVencidos(store, LIBRO_ID);
      } else {
        const ingreso = crearIngresoPuntual(
          nuevaId(),
          crearMoneda(cuenta.moneda, monto),
          cuenta.id,
          fecha,
          actualizadoEn,
        );
        await store.guardar({
          id: ingreso.id,
          libroId: LIBRO_ID,
          moneda: ingreso.monto.currency,
          monto: ingreso.monto.amount,
          tipoDeMovimiento: 'ingreso',
          fecha: ingreso.fecha,
          cuentaId: ingreso.cuentaId,
          actualizadoEn: ingreso.actualizadoEn,
        });
      }
      router.back();
    } catch {
      setError('No pudimos guardar el ingreso en este dispositivo. Inténtalo de nuevo.');
    }
  }

  const selectorFrecuenciaVisible = recurrente || (editando && tipoEditado === 'serie');

  return (
    <Pantalla>
      <Titulo>{editando ? 'Editar ingreso' : 'Nuevo ingreso'}</Titulo>
      <Cargando cargando={cargando} />
      {error !== null && <Aviso>{error}</Aviso>}
      {montoModificado && <Aviso>{AVISO_CORRECCION_MONTO}</Aviso>}
      <Formulario>
        <Texto muted>Cuenta que recibe el ingreso</Texto>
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
        <Texto muted>Fecha del ingreso</Texto>
        <DateTimePicker
          mode="date"
          value={fecha}
          onValueChange={cambiarFecha}
        />
        {!editando && (
          <View style={{ flexDirection: 'row', gap: ESPACIADO.md }}>
            <Boton
              onPress={() => setRecurrente(false)}
              variante={recurrente ? 'secundario' : 'primario'}
            >
              Puntual
            </Boton>
            <Boton
              onPress={() => setRecurrente(true)}
              variante={recurrente ? 'primario' : 'secundario'}
            >
              Recurrente
            </Boton>
          </View>
        )}
        {selectorFrecuenciaVisible && (
          <View style={{ flexDirection: 'row', gap: ESPACIADO.md }}>
            <Boton
              onPress={() => setFrecuencia('semanal')}
              variante={frecuencia === 'semanal' ? 'primario' : 'secundario'}
            >
              Semanal
            </Boton>
            <Boton
              onPress={() => setFrecuencia('quincenal')}
              variante={frecuencia === 'quincenal' ? 'primario' : 'secundario'}
            >
              Quincenal
            </Boton>
            <Boton
              onPress={() => setFrecuencia('mensual')}
              variante={frecuencia === 'mensual' ? 'primario' : 'secundario'}
            >
              Mensual
            </Boton>
          </View>
        )}
        <Boton onPress={() => void guardar()}>Guardar ingreso</Boton>
      </Formulario>
    </Pantalla>
  );
}

function Cargando({ cargando }: { cargando: boolean }) {
  if (!cargando) {
    return null;
  }
  return <Texto muted>Cargando tus cuentas…</Texto>;
}