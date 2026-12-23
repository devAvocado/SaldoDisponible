import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { View } from 'react-native';
import { crearMoneda, instanciasVencidas, totalDeIngresosPorMoneda } from '@saldo-disponible/domain';
import type { Cuenta, IngresoRecurrente, Registro } from '@saldo-disponible/storage';
import { LIBRO_ID, store } from '@/storage';
import { formatearDinero } from '@/dinero';
import { formatearFecha } from '@/fechas';
import { serieADominio } from '@/generador';
import { Aviso, Boton, Pantalla, Titulo, Texto } from '@/ui/primitivas';
import { ESPACIADO } from '@saldo-disponible/design-tokens';

function nombreDeCuenta(cuentas: readonly Cuenta[], cuentaId: string): string {
  const cuenta = cuentas.find((existente) => existente.id === cuentaId);
  return cuenta === undefined ? cuentaId : cuenta.nombre;
}

export default function Ingresos() {
  const [ingresos, setIngresos] = useState<readonly Registro[]>([]);
  const [cuentas, setCuentas] = useState<readonly Cuenta[]>([]);
  const [series, setSeries] = useState<readonly IngresoRecurrente[]>([]);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      Promise.all([
        store.obtenerPorLibro(LIBRO_ID),
        store.obtenerCuentasPorLibro(LIBRO_ID),
        store.obtenerIngresosRecurrentesPorLibro(LIBRO_ID),
      ])
        .then(([todos, cuentasLibro, seriesLibro]) => {
          setIngresos(todos.filter((registro) => registro.tipoDeMovimiento === 'ingreso'));
          setCuentas(cuentasLibro);
          setSeries(seriesLibro);
          setError(null);
        })
        .catch(() => {
          setError('No pudimos leer tus ingresos de este dispositivo. Inténtalo de nuevo al abrir la app.');
        });
    }, []),
  );

  const totales = totalDeIngresosPorMoneda(
    ingresos.map((registro) => crearMoneda(registro.moneda, registro.monto)),
  );
  const etiquetas = new Map<string, string>();
  for (const serie of series) {
    const etiqueta = `recurrente ${serie.frecuencia}`;
    for (const instancia of instanciasVencidas(serieADominio(serie), new Date())) {
      etiquetas.set(instancia.id, etiqueta);
    }
  }
  const ordenados = [...ingresos].sort((a, b) => a.fecha - b.fecha || a.id.localeCompare(b.id));

  return (
    <Pantalla>
      <Titulo>Ingresos</Titulo>
      {ingresos.length === 0 ? (
        <Texto>Aún no hay ingresos. Registra el primero para empezar a ver tu flujo.</Texto>
      ) : (
        <Texto>
          Ingresos registrados: {totales.map((monto) => formatearDinero(monto)).join(' · ')}
        </Texto>
      )}
      {error !== null && <Aviso>{error}</Aviso>}
      {ordenados.map((registro) => {
        const etiqueta = etiquetas.get(registro.id);
        return (
          <View key={registro.id} style={{ gap: ESPACIADO.xs }}>
            <Titulo>{formatearFecha(registro.fecha)}</Titulo>
            <Texto>
              {nombreDeCuenta(cuentas, registro.cuentaId)} ·{' '}
              {formatearDinero(crearMoneda(registro.moneda, registro.monto))}
            </Texto>
            {etiqueta !== undefined && <Texto muted>{etiqueta}</Texto>}
          </View>
        );
      })}
      <Boton onPress={() => router.push('/ingreso')}>Nuevo ingreso</Boton>
    </Pantalla>
  );
}