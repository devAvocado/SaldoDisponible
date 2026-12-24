import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { Alert, View } from 'react-native';
import { crearMoneda, totalDeGastosPorMoneda } from '@saldo-disponible/domain';
import type { Money } from '@saldo-disponible/domain';
import type { Cuenta, Registro } from '@saldo-disponible/storage';
import { LIBRO_ID, store } from '@/storage';
import { formatearDinero } from '@/dinero';
import { formatearFecha } from '@/fechas';
import { Aviso, Boton, Pantalla, Titulo, Texto } from '@/ui/primitivas';
import { ESPACIADO } from '@saldo-disponible/design-tokens';

function nombreDeCuenta(cuentas: readonly Cuenta[], cuentaId: string): string {
  const cuenta = cuentas.find((existente) => existente.id === cuentaId);
  return cuenta === undefined ? 'cuenta eliminada' : cuenta.nombre;
}

function montosDe(gastos: readonly Registro[]): Money[] {
  return gastos.map((registro) => crearMoneda(registro.moneda, registro.monto));
}

function nombresDeComercio(gastos: readonly Registro[]): string[] {
  const nombres = new Set<string>();
  for (const registro of gastos) {
    if (registro.comercio !== undefined) {
      nombres.add(registro.comercio);
    }
  }
  return Array.from(nombres).sort((a, b) => a.localeCompare(b));
}

export default function Gastos() {
  const [gastos, setGastos] = useState<readonly Registro[]>([]);
  const [cuentas, setCuentas] = useState<readonly Cuenta[]>([]);
  const [error, setError] = useState<string | null>(null);

  const recargar = useCallback(async () => {
    try {
      const [todos, cuentasLibro] = await Promise.all([
        store.obtenerPorLibro(LIBRO_ID),
        store.obtenerCuentasPorLibro(LIBRO_ID),
      ]);
      setGastos(todos.filter((registro) => registro.tipoDeMovimiento === 'gasto'));
      setCuentas(cuentasLibro);
      setError(null);
    } catch {
      setError('No pudimos leer tus gastos de este dispositivo. Inténtalo de nuevo al abrir la app.');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void recargar();
    }, [recargar]),
  );

  const totales = totalDeGastosPorMoneda(montosDe(gastos));
  const ordenados = [...gastos].sort((a, b) => b.fecha - a.fecha || a.id.localeCompare(b.id));
  const comercios = nombresDeComercio(gastos);

  async function eliminarGasto(registro: Registro): Promise<void> {
    try {
      await store.eliminar(registro.id);
      await recargar();
    } catch {
      setError('No pudimos eliminar el gasto en este dispositivo. Inténtalo de nuevo.');
    }
  }

  function confirmarEliminacion(registro: Registro): void {
    Alert.alert(
      'Eliminar gasto',
      'Se eliminará de tu historial en este dispositivo. Si lo necesitas, puedes volver a registrarlo.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: () => void eliminarGasto(registro),
        },
      ],
    );
  }

  return (
    <Pantalla>
      <Titulo>Gastos</Titulo>
      {gastos.length === 0 ? (
        <Texto>Aún no hay gastos. Registra el primero para empezar a ver a dónde va tu dinero.</Texto>
      ) : (
        <Texto>Gastos registrados: {totales.map((monto) => formatearDinero(monto)).join(' · ')}</Texto>
      )}
      {error !== null && <Aviso>{error}</Aviso>}
      {ordenados.map((registro) => (
        <View key={registro.id} style={{ gap: ESPACIADO.xs }}>
          <Titulo>{formatearFecha(registro.fecha)}</Titulo>
          <Texto>
            {nombreDeCuenta(cuentas, registro.cuentaId)} ·{' '}
            {formatearDinero(crearMoneda(registro.moneda, registro.monto))}
          </Texto>
          <Texto muted>
            {registro.categoria === undefined ? 'Sin categoría' : registro.categoria}
            {registro.comercio !== undefined ? ` · ${registro.comercio}` : ''}
          </Texto>
          <View style={{ flexDirection: 'row', gap: ESPACIADO.md }}>
            <Boton
              onPress={() => router.push(`/gasto?id=${registro.id}`)}
              variante="secundario"
            >
              Editar
            </Boton>
            <Boton
              onPress={() => confirmarEliminacion(registro)}
              variante="secundario"
            >
              Eliminar
            </Boton>
          </View>
        </View>
      ))}
      <Titulo>Por comercio</Titulo>
      {comercios.length === 0 ? (
        <Texto muted>Aún no hay gastos con comercio registrado.</Texto>
      ) : (
        comercios.map((nombre) => {
          const compras = ordenados.filter((registro) => registro.comercio === nombre);
          return (
            <View key={nombre} style={{ gap: ESPACIADO.xs }}>
              <Texto>
                {nombre} · {compras.length} {compras.length === 1 ? 'compra' : 'compras'} ·{' '}
                {totalDeGastosPorMoneda(montosDe(compras))
                  .map((monto) => formatearDinero(monto))
                  .join(' · ')}
              </Texto>
              <Boton
                onPress={() => router.push({ pathname: '/comercio', params: { nombre } })}
                variante="secundario"
              >
                Ver compras de {nombre}
              </Boton>
            </View>
          );
        })
      )}
      <Boton onPress={() => router.push('/gasto')}>Nuevo gasto</Boton>
    </Pantalla>
  );
}