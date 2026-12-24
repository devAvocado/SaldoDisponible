import { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Alert, View } from 'react-native';
import { crearCuenta, crearMoneda, estimacionAnual } from '@saldo-disponible/domain';
import type { Currency } from '@saldo-disponible/domain';
import { LIBRO_ID, nuevaId, ahoraEnMs, store } from '@/storage';
import { formatearDinero, parsearMonto } from '@/dinero';
import { Aviso, Boton, CampoTexto, Formulario, Pantalla, Titulo, Texto } from '@/ui/primitivas';
import { ESPACIADO } from '@saldo-disponible/design-tokens';

function parsearTasa(texto: string): number | undefined {
  const limpio = texto.trim();
  if (limpio === '') {
    return undefined;
  }
  const valor = Number(limpio);
  return Number.isFinite(valor) && valor >= 0 ? valor : undefined;
}

export default function Cuenta() {
  const parametros = useLocalSearchParams();
  const id = typeof parametros['id'] === 'string' ? parametros['id'] : undefined;
  const editando = id !== undefined;

  const [nombre, setNombre] = useState('');
  const [textoSaldo, setTextoSaldo] = useState('');
  const [textoTasa, setTextoTasa] = useState('');
  const [textoMontoMinimo, setTextoMontoMinimo] = useState('');
  const [moneda, setMoneda] = useState<Currency>('CRC');
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(editando);

  useEffect(() => {
    if (!editando) {
      return;
    }
    store
      .obtenerCuentasPorLibro(LIBRO_ID)
      .then((cuentas) => {
        const existente = cuentas.find((cuenta) => cuenta.id === id);
        if (existente === undefined) {
          setError('La cuenta que quieres editar ya no existe.');
          return;
        }
        setNombre(existente.nombre);
        setTextoSaldo(String(existente.saldoInicial));
        setTextoTasa(existente.tasaAnualPorCiento === undefined ? '' : String(existente.tasaAnualPorCiento));
        setTextoMontoMinimo(existente.montoMinimo === undefined ? '' : String(existente.montoMinimo));
        setMoneda(existente.moneda);
      })
      .catch(() => {
        setError('No pudimos leer la cuenta de este dispositivo. Inténtalo de nuevo.');
      })
      .finally(() => setCargando(false));
  }, [editando, id]);

  const saldo = parsearMonto(textoSaldo, moneda);
  const montoMinimo = textoMontoMinimo.trim() === '' ? null : parsearMonto(textoMontoMinimo, moneda);
  const tasa = textoTasa.trim() === '' ? undefined : parsearTasa(textoTasa);
  const estimacion =
    saldo !== null && tasa !== undefined ? estimacionAnual(crearMoneda(moneda, saldo), tasa) : null;

  async function guardar() {
    if (nombre.trim() === '') {
      setError('La cuenta necesita un nombre.');
      return;
    }
    if (saldo === null) {
      setError(
        moneda === 'CRC'
          ? 'El saldo inicial debe ser un entero de colones mayor o igual a cero.'
          : 'El saldo inicial debe ser un monto válido en dólares mayor o igual a cero.',
      );
      return;
    }
    if (textoMontoMinimo.trim() !== '' && montoMinimo === null) {
      setError('El monto mínimo debe ser un monto válido mayor o igual a cero.');
      return;
    }
    if (textoTasa.trim() !== '' && tasa === undefined) {
      setError('La tasa anual debe ser un número mayor o igual a cero.');
      return;
    }
    const actualizadoEn = ahoraEnMs();
    const cuentaDominio = crearCuenta(
      id ?? nuevaId(),
      nombre.trim(),
      crearMoneda(moneda, saldo),
      tasa,
      montoMinimo === null ? undefined : crearMoneda(moneda, montoMinimo),
      actualizadoEn,
    );
    try {
      await store.guardarCuenta({
        id: cuentaDominio.id,
        libroId: LIBRO_ID,
        nombre: cuentaDominio.nombre,
        moneda,
        saldoInicial: saldo,
        ...(tasa !== undefined ? { tasaAnualPorCiento: tasa } : {}),
        ...(montoMinimo !== null ? { montoMinimo } : {}),
        actualizadoEn,
      });
      router.back();
    } catch {
      setError('No pudimos guardar la cuenta en este dispositivo. Inténtalo de nuevo.');
    }
  }

  async function eliminar() {
    if (id === undefined) {
      return;
    }
    try {
      await store.eliminarCuenta(id);
      router.back();
    } catch {
      setError('No pudimos eliminar la cuenta de este dispositivo. Inténtalo de nuevo.');
    }
  }

  function confirmarEliminacion(): void {
    Alert.alert(
      'Eliminar cuenta',
      'Se eliminará de este dispositivo. Los ingresos y gastos ligados a esta cuenta no se tocan: su historial queda intacto.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: () => void eliminar(),
        },
      ],
    );
  }

  return (
    <Pantalla>
      <Titulo>{editando ? 'Editar cuenta' : 'Nueva cuenta'}</Titulo>
      <Cargando cargando={cargando} />
      {error !== null && <Aviso>{error}</Aviso>}
      <Formulario>
        <CampoTexto placeholder="Nombre de la cuenta" value={nombre} onChangeText={setNombre} />
        <View style={{ flexDirection: 'row', gap: ESPACIADO.md }}>
          <Boton
            onPress={() => setMoneda('CRC')}
            variante={moneda === 'CRC' ? 'primario' : 'secundario'}
          >
            ₡ colones
          </Boton>
          <Boton
            onPress={() => setMoneda('USD')}
            variante={moneda === 'USD' ? 'primario' : 'secundario'}
          >
            $ dólares
          </Boton>
        </View>
        <CampoTexto
          placeholder={moneda === 'CRC' ? 'Saldo inicial en colones' : 'Saldo inicial en dólares'}
          value={textoSaldo}
          onChangeText={setTextoSaldo}
          keyboardType="default"
        />
        <CampoTexto
          placeholder="Tasa anual en % (opcional, solo informativa)"
          value={textoTasa}
          onChangeText={setTextoTasa}
        />
        <CampoTexto
          placeholder="Monto mínimo (opcional)"
          value={textoMontoMinimo}
          onChangeText={setTextoMontoMinimo}
        />
        {estimacion !== null && (
          <Texto muted>
            Con esta tasa podrías generar ~{formatearDinero(estimacion)} al año. Es una
            estimación de apoyo: las tasas suelen ser bajas y el cálculo rara vez coincide
            con lo que paga el banco. Nunca se suma a tu saldo ni se guarda como registro.
          </Texto>
        )}
        <Boton onPress={guardar}>Guardar cuenta</Boton>
        {editando && (
          <Boton onPress={confirmarEliminacion} variante="secundario">
            Eliminar cuenta
          </Boton>
        )}
      </Formulario>
    </Pantalla>
  );
}

function Cargando({ cargando }: { cargando: boolean }) {
  if (!cargando) {
    return null;
  }
  return <Texto muted>Cargando la cuenta…</Texto>;
}