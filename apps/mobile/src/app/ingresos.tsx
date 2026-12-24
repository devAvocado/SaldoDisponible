import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { View } from 'react-native';
import {
  crearMoneda,
  esInstanciaDeSerie,
  instanciasVencidas,
  totalDeIngresosPorMoneda,
} from '@saldo-disponible/domain';
import type { Cuenta, IngresoRecurrente, Registro } from '@saldo-disponible/storage';
import { LIBRO_ID, store } from '@/storage';
import { formatearDinero } from '@/dinero';
import { formatearFecha } from '@/fechas';
import { serieADominio } from '@/generador';
import { Aviso, Boton, Pantalla, Titulo, Texto } from '@/ui/primitivas';
import { ESPACIADO } from '@saldo-disponible/design-tokens';

function nombreDeCuenta(cuentas: readonly Cuenta[], cuentaId: string): string {
  const cuenta = cuentas.find((existente) => existente.id === cuentaId);
  return cuenta === undefined ? 'cuenta eliminada' : cuenta.nombre;
}

function esInstanciaDeAlgunaSerie(registroId: string, series: readonly IngresoRecurrente[]): boolean {
  return series.some((serie) => esInstanciaDeSerie(registroId, serie.id));
}

export default function Ingresos() {
  const [ingresos, setIngresos] = useState<readonly Registro[]>([]);
  const [cuentas, setCuentas] = useState<readonly Cuenta[]>([]);
  const [series, setSeries] = useState<readonly IngresoRecurrente[]>([]);
  const [error, setError] = useState<string | null>(null);

  const recargar = useCallback(async () => {
    try {
      const [todos, cuentasLibro, seriesLibro] = await Promise.all([
        store.obtenerPorLibro(LIBRO_ID),
        store.obtenerCuentasPorLibro(LIBRO_ID),
        store.obtenerIngresosRecurrentesPorLibro(LIBRO_ID),
      ]);
      setIngresos(todos.filter((registro) => registro.tipoDeMovimiento === 'ingreso'));
      setCuentas(cuentasLibro);
      setSeries(seriesLibro);
      setError(null);
    } catch {
      setError('No pudimos leer tus ingresos de este dispositivo. Inténtalo de nuevo al abrir la app.');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void recargar();
    }, [recargar]),
  );

  async function eliminarRegistro(registroId: string): Promise<void> {
    try {
      await store.eliminar(registroId);
      await recargar();
    } catch {
      setError('No pudimos eliminar ese ingreso de este dispositivo. Inténtalo de nuevo.');
    }
  }

  async function eliminarSerie(serieId: string): Promise<void> {
    try {
      await store.eliminarIngresoRecurrente(serieId);
      await recargar();
    } catch {
      setError('No pudimos eliminar esa serie de este dispositivo. Inténtalo de nuevo.');
    }
  }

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
      {ingresos.length === 0 && series.length === 0 ? (
        <Texto>Aún no hay ingresos. Registra el primero para empezar a ver tu flujo.</Texto>
      ) : (
        <Texto>
          Ingresos registrados: {totales.map((monto) => formatearDinero(monto)).join(' · ')}
        </Texto>
      )}
      {error !== null && <Aviso>{error}</Aviso>}
      {ordenados.map((registro) => {
        const etiqueta = etiquetas.get(registro.id);
        const esInstancia = esInstanciaDeAlgunaSerie(registro.id, series);
        return (
          <View key={registro.id} style={{ gap: ESPACIADO.xs }}>
            <Titulo>{formatearFecha(registro.fecha)}</Titulo>
            <Texto>
              {nombreDeCuenta(cuentas, registro.cuentaId)} ·{' '}
              {formatearDinero(crearMoneda(registro.moneda, registro.monto))}
            </Texto>
            {etiqueta !== undefined && <Texto muted>{etiqueta}</Texto>}
            <View style={{ flexDirection: 'row', gap: ESPACIADO.md }}>
              <Boton
                onPress={() => router.push(`/ingreso?id=${registro.id}`)}
                variante="secundario"
              >
                Editar
              </Boton>
              {!esInstancia && (
                <Boton
                  onPress={() => void eliminarRegistro(registro.id)}
                  variante="secundario"
                >
                  Eliminar
                </Boton>
              )}
            </View>
          </View>
        );
      })}
      <Titulo>Series recurrentes</Titulo>
      {series.length === 0 ? (
        <Texto muted>Aún no hay series recurrentes.</Texto>
      ) : (
        series.map((serie) => (
          <View key={serie.id} style={{ gap: ESPACIADO.xs }}>
            <Texto>
              Recurrente {serie.frecuencia} ·{' '}
              {nombreDeCuenta(cuentas, serie.cuentaId)} ·{' '}
              {formatearDinero(crearMoneda(serie.moneda, serie.monto))} desde{' '}
              {formatearFecha(serie.fechaInicio)}
            </Texto>
            <View style={{ flexDirection: 'row', gap: ESPACIADO.md }}>
              <Boton
                onPress={() => router.push(`/ingreso?id=${serie.id}`)}
                variante="secundario"
              >
                Editar
              </Boton>
              <Boton
                onPress={() => void eliminarSerie(serie.id)}
                variante="secundario"
              >
                Eliminar
              </Boton>
            </View>
          </View>
        ))
      )}
      <Boton onPress={() => router.push('/ingreso')}>Nuevo ingreso</Boton>
    </Pantalla>
  );
}