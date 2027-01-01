import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { View } from 'react-native';
import { crearMoneda } from '@saldo-disponible/domain';
import type { Cuenta, Pool, Tarjeta } from '@saldo-disponible/storage';
import { LIBRO_ID, store } from '@/storage';
import { formatearDinero } from '@/dinero';
import { Aviso, Boton, Pantalla, Titulo, Texto } from '@/ui/primitivas';
import { ESPACIADO } from '@saldo-disponible/design-tokens';

function nombreDeCuenta(cuentas: readonly Cuenta[], cuentaId: string): string {
  const cuenta = cuentas.find((existente) => existente.id === cuentaId);
  return cuenta === undefined ? 'cuenta eliminada' : cuenta.nombre;
}

function nombreDePool(pools: readonly Pool[], poolId: string | null): string {
  if (poolId === null) {
    return 'pool eliminado';
  }
  const pool = pools.find((existente) => existente.id === poolId);
  return pool === undefined ? 'pool eliminado' : pool.nombre;
}

export default function Tarjetas() {
  const [tarjetas, setTarjetas] = useState<readonly Tarjeta[]>([]);
  const [cuentas, setCuentas] = useState<readonly Cuenta[]>([]);
  const [pools, setPools] = useState<readonly Pool[]>([]);
  const [error, setError] = useState<string | null>(null);

  const recargar = useCallback(async () => {
    try {
      const [listaTarjetas, listaCuentas, listaPools] = await Promise.all([
        store.obtenerTarjetasPorLibro(LIBRO_ID),
        store.obtenerCuentasPorLibro(LIBRO_ID),
        store.obtenerPoolsPorLibro(LIBRO_ID),
      ]);
      setTarjetas(listaTarjetas);
      setCuentas(listaCuentas);
      setPools(listaPools);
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
        Aquí solo se guardan datos de referencia de tus tarjetas: nombre, tipo, día de corte y días
        de gracia. Las tarjetas de crédito comparten un pool con el límite de su línea. Nunca se
        guardan números de tarjeta ni CVV.
      </Texto>
      {tarjetas.length === 0 ? (
        <Texto>Aún no hay tarjetas. Guarda la primera con sus datos de referencia.</Texto>
      ) : null}
      {error !== null && <Aviso>{error}</Aviso>}
      {pools
        .filter((pool) => tarjetas.some((tarjeta) => tarjeta.poolId === pool.id))
        .map((pool) => {
          const delPool = tarjetas.filter((tarjeta) => tarjeta.poolId === pool.id);
          return (
            <View key={pool.id} style={{ gap: ESPACIADO.xs }}>
              <Titulo>Pool: {pool.nombre}</Titulo>
              <Texto>
                Límite del pool: {formatearDinero(crearMoneda(pool.moneda, pool.limite))}
              </Texto>
              {delPool.map((tarjeta) => (
                <TarjetaFila
                  key={tarjeta.id}
                  tarjeta={tarjeta}
                  cuentas={cuentas}
                  pools={pools}
                  onEditar={() => router.push(`/tarjeta?id=${tarjeta.id}`)}
                  onEliminar={() => void eliminarTarjeta(tarjeta.id)}
                />
              ))}
            </View>
          );
        })}
      {tarjetas
        .filter((tarjeta) => tarjeta.tipo === 'debito' || tarjeta.poolId === null)
        .map((tarjeta) => (
          <TarjetaFila
            key={tarjeta.id}
            tarjeta={tarjeta}
            cuentas={cuentas}
            pools={pools}
            onEditar={() => router.push(`/tarjeta?id=${tarjeta.id}`)}
            onEliminar={() => void eliminarTarjeta(tarjeta.id)}
          />
        ))}
      <Boton onPress={() => router.push('/tarjeta')}>Nueva tarjeta</Boton>
    </Pantalla>
  );
}

function TarjetaFila({
  tarjeta,
  cuentas,
  pools,
  onEditar,
  onEliminar,
}: {
  tarjeta: Tarjeta;
  cuentas: readonly Cuenta[];
  pools: readonly Pool[];
  onEditar: () => void;
  onEliminar: () => void;
}) {
  return (
    <View style={{ gap: ESPACIADO.xs }}>
      <Titulo>{tarjeta.nombre}</Titulo>
      <Texto muted>
        {tarjeta.tipo === 'credito' ? 'Crédito' : 'Débito'} · corte el día {tarjeta.diaDeCorte}
        {tarjeta.diasDeGracia !== null ? ` · ${tarjeta.diasDeGracia} días de gracia` : ''}
      </Texto>
      {tarjeta.tipo === 'credito' && (
        <Texto>Pool: {nombreDePool(pools, tarjeta.poolId)}</Texto>
      )}
      {tarjeta.tipo === 'debito' && tarjeta.cuentaId !== null && (
        <Texto>Ligada a: {nombreDeCuenta(cuentas, tarjeta.cuentaId)}</Texto>
      )}
      <View style={{ flexDirection: 'row', gap: ESPACIADO.md }}>
        <Boton onPress={onEditar} variante="secundario">
          Editar
        </Boton>
        <Boton onPress={onEliminar} variante="secundario">
          Eliminar
        </Boton>
      </View>
    </View>
  );
}
