import { useCallback, useState } from 'react';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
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

function enMesActual(fechaMs: number): boolean {
  const hoy = new Date();
  const momento = new Date(fechaMs);
  return (
    momento.getUTCFullYear() === hoy.getUTCFullYear() &&
    momento.getUTCMonth() === hoy.getUTCMonth()
  );
}

export default function Comercio() {
  const parametros = useLocalSearchParams();
  const nombre = typeof parametros['nombre'] === 'string' ? parametros['nombre'] : undefined;

  const [compras, setCompras] = useState<readonly Registro[]>([]);
  const [cuentas, setCuentas] = useState<readonly Cuenta[]>([]);
  const [verTodo, setVerTodo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recargar = useCallback(async () => {
    try {
      const [todos, cuentasLibro] = await Promise.all([
        store.obtenerPorLibro(LIBRO_ID),
        store.obtenerCuentasPorLibro(LIBRO_ID),
      ]);
      setCompras(todos.filter((registro) => registro.tipoDeMovimiento === 'gasto' && registro.comercio === nombre));
      setCuentas(cuentasLibro);
      setError(null);
    } catch {
      setError('No pudimos leer las compras de este comercio en este dispositivo. Inténtalo de nuevo al abrir la app.');
    }
  }, [nombre]);

  useFocusEffect(
    useCallback(() => {
      void recargar();
    }, [recargar]),
  );

  const ordenadas = [...compras].sort((a, b) => b.fecha - a.fecha || a.id.localeCompare(b.id));
  const delMes = ordenadas.filter((registro) => enMesActual(registro.fecha));
  const visibles = verTodo ? ordenadas : delMes;
  const totales = totalDeGastosPorMoneda(montosDe(visibles));

  return (
    <Pantalla>
      <Titulo>{nombre === undefined ? 'Comercio' : nombre}</Titulo>
      {compras.length === 0 ? (
        <Texto>Este comercio aún no tiene compras registradas.</Texto>
      ) : (
        <Texto>
          {verTodo ? 'Todas las compras' : 'Compras del mes actual'}:{' '}
          {totales.length === 0
            ? 'sin gastos'
            : totales.map((monto) => formatearDinero(monto)).join(' · ')}
        </Texto>
      )}
      {error !== null && <Aviso>{error}</Aviso>}
      {compras.length > 0 && (
        <Boton
          onPress={() => setVerTodo(!verTodo)}
          variante="secundario"
        >
          {verTodo ? 'Ver solo el mes actual' : 'Ver todas las compras'}
        </Boton>
      )}
      {visibles.map((registro) => (
        <View key={registro.id} style={{ gap: ESPACIADO.xs }}>
          <Titulo>{formatearFecha(registro.fecha)}</Titulo>
          <Texto>
            {nombreDeCuenta(cuentas, registro.cuentaId)} ·{' '}
            {formatearDinero(crearMoneda(registro.moneda, registro.monto))}
          </Texto>
          <Texto muted>
            {registro.categoria ?? 'Sin categoría'}
            {registro.subcategoria !== undefined ? ` · ${registro.subcategoria}` : ''}
            {registro.detalle !== undefined ? ` · ${registro.detalle}` : ''}
          </Texto>
        </View>
      ))}
    </Pantalla>
  );
}