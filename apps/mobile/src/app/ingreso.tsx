import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { crearIngresoPuntual, crearIngresoRecurrente, crearMoneda } from '@saldo-disponible/domain';
import type { Frecuencia } from '@saldo-disponible/domain';
import type { Cuenta } from '@saldo-disponible/storage';
import { LIBRO_ID, nuevaId, ahoraEnMs, store } from '@/storage';
import { parsearMonto } from '@/dinero';
import { generarIngresosVencidos } from '@/generador';
import { Aviso, Boton, CampoTexto, Formulario, Pantalla, Titulo, Texto } from '@/ui/primitivas';
import { ESPACIADO } from '@saldo-disponible/design-tokens';

export default function Ingreso() {
  const [cuentas, setCuentas] = useState<readonly Cuenta[]>([]);
  const [cuentaId, setCuentaId] = useState<string | null>(null);
  const [textoMonto, setTextoMonto] = useState('');
  const [fecha, setFecha] = useState(() => new Date());
  const [recurrente, setRecurrente] = useState(false);
  const [frecuencia, setFrecuencia] = useState<Frecuencia>('mensual');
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
      if (recurrente) {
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

  return (
    <Pantalla>
      <Titulo>Nuevo ingreso</Titulo>
      <Cargando cargando={cargando} />
      {error !== null && <Aviso>{error}</Aviso>}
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
          onChange={(_evento, fechaNueva) => {
            if (fechaNueva !== undefined) {
              setFecha(fechaNueva);
            }
          }}
        />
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
        {recurrente && (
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
        <Boton onPress={guardar}>Guardar ingreso</Boton>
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