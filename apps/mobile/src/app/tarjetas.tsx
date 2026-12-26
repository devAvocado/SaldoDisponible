import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { View } from 'react-native';
import { crearMoneda } from '@saldo-disponible/domain';
import type { Cuenta, Tarjeta } from '@saldo-disponible/storage';
import { LIBRO_ID, store } from '@/storage';
import { formatearDinero } from '@/dinero';
import { Aviso, Boton, Pantalla, Titulo, Texto } from '@/ui/primitivas';
import { ESPACIADO } from '@saldo-disponible/design-tokens';

function nombreDeCuenta(cuentas: readonly Cuenta[], cuentaId: string): string {
  const cuenta = cuentas.find((existente) => existente.id === cuentaId);
  return cuenta === undefined ? 'cuenta eliminada' : cuenta.nombre;
}

export default function Tarjetas() {
  const [tarjetas, setTarjetas] = useState<readonly Tarjeta[]>([]);
  const [cuentas, setCuentas] = useState<readonly Cuenta[]>([]);
  const [error, setError] = useState<string | null>(null);

  const recargar = useCallback(async () => {
    try {
      const [listaTarjetas, listaCuentas] = await Promise.all([
        store.obtenerTarjetasPorLibro(LIBRO_ID),
        store.obtenerCuentasPorLibro(LIBRO_ID),
      ]);
      setTarjetas(listaTarjetas);
      setCuentas(listaCuentas);
      setError(null);
    } catch {
      setError('No pudimos leer tus tarjetas de este dispositivo. Inténtalo de nuevo al abrir la app.');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void recargar();
    }, [recargar]),
  );

  async function eliminarTarjeta(tarjetaId: string): Promise<void> {
    try {
      await store.eliminarTarjeta(tarjetaId);
      await recargar();
    } catch {
      setError('No pudimos eliminar esa tarjeta de este dispositivo. Inténtalo de nuevo.');
    }
  }

  return (
    <Pantalla>
      <Titulo>Tarjetas</Titulo>
      <Texto muted>
        Aquí solo se guardan datos de referencia de tus tarjetas: nombre, tipo, día de corte,
        límite de crédito y días de gracia. Nunca se guardan números de tarjeta ni CVV.
      </Texto>
      {tarjetas.length === 0 ? (
        <Texto>Aún no hay tarjetas. Guarda la primera con sus datos de referencia.</Texto>
      ) : null}
      {error !== null && <Aviso>{error}</Aviso>}
      {tarjetas.map((tarjeta) => (
        <View key={tarjeta.id} style={{ gap: ESPACIADO.xs }}>
          <Titulo>{tarjeta.nombre}</Titulo>
          <Texto muted>
            {tarjeta.tipo === 'credito' ? 'Crédito' : 'Débito'} · corte el día {tarjeta.diaDeCorte}
          </Texto>
          {tarjeta.tipo === 'credito' &&
            (tarjeta.limite !== null || tarjeta.diasDeGracia !== null) && (
              <Texto>
                {tarjeta.limite !== null
                  ? `Límite: ${formatearDinero(crearMoneda(tarjeta.moneda, tarjeta.limite))}`
                  : ''}
                {tarjeta.diasDeGracia !== null
                  ? `${tarjeta.limite !== null ? ' · ' : ''}${tarjeta.diasDeGracia} días de gracia`
                  : ''}
              </Texto>
            )}
          {tarjeta.tipo === 'debito' && tarjeta.cuentaId !== null && (
            <Texto>Ligada a: {nombreDeCuenta(cuentas, tarjeta.cuentaId)}</Texto>
          )}
          <View style={{ flexDirection: 'row', gap: ESPACIADO.md }}>
            <Boton
              onPress={() => router.push(`/tarjeta?id=${tarjeta.id}`)}
              variante="secundario"
            >
              Editar
            </Boton>
            <Boton
              onPress={() => void eliminarTarjeta(tarjeta.id)}
              variante="secundario"
            >
              Eliminar
            </Boton>
          </View>
        </View>
      ))}
      <Boton onPress={() => router.push('/tarjeta')}>Nueva tarjeta</Boton>
    </Pantalla>
  );
}
