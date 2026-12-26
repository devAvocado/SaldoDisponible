import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { Pressable } from 'react-native';
import {
  crearCuenta,
  crearMoneda,
  estimacionAnual,
  saldosPorMoneda,
  saludoDesdeDominio,
} from '@saldo-disponible/domain';
import type { Cuenta as CuentaDominio } from '@saldo-disponible/domain';
import type { Cuenta } from '@saldo-disponible/storage';
import { LIBRO_ID, store } from '@/storage';
import { formatearDinero } from '@/dinero';
import { generarIngresosVencidos } from '@/generador';
import { Aviso, Boton, Pantalla, Titulo, Texto } from '@/ui/primitivas';
import { ESPACIADO } from '@saldo-disponible/design-tokens';

function cuentaADominio(cuenta: Cuenta): CuentaDominio {
  return crearCuenta(
    cuenta.id,
    cuenta.nombre,
    crearMoneda(cuenta.moneda, cuenta.saldoInicial),
    cuenta.tasaAnualPorCiento,
    cuenta.montoMinimo === undefined ? undefined : crearMoneda(cuenta.moneda, cuenta.montoMinimo),
    cuenta.actualizadoEn,
  );
}

export default function Cuentas() {
  const [cuentas, setCuentas] = useState<readonly Cuenta[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [errorIngresos, setErrorIngresos] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      store
        .obtenerCuentasPorLibro(LIBRO_ID)
        .then((lista) => {
          setCuentas(lista);
          setError(null);
        })
        .catch(() => {
          setError('No pudimos leer tus cuentas de este dispositivo. Inténtalo de nuevo al abrir la app.');
        });
    }, []),
  );

  useFocusEffect(
    useCallback(() => {
      generarIngresosVencidos(store, LIBRO_ID).catch(() => {
        setErrorIngresos(
          'No pudimos generar tus ingresos recurrentes en este dispositivo. Se reintentará al abrir la app.',
        );
      });
    }, []),
  );

  const dominios = cuentas.map(cuentaADominio);
  const totales = saldosPorMoneda(dominios);

  return (
    <Pantalla>
      <Titulo>{saludoDesdeDominio()}</Titulo>
      {totales.length === 0 ? (
        <Texto muted>Aún no hay cuentas. Crea la primera con tu saldo inicial.</Texto>
      ) : (
        <Texto>
          {totales.map((monto) => formatearDinero(monto)).join(' · ')} en cuentas
        </Texto>
      )}
      {error !== null && <Aviso>{error}</Aviso>}
      {errorIngresos !== null && <Aviso>{errorIngresos}</Aviso>}
      {cuentas.map((cuenta) => (
        <Pressable
          key={cuenta.id}
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/cuenta', params: { id: cuenta.id } })}
          style={{ gap: ESPACIADO.xs }}
        >
          <Titulo>{cuenta.nombre}</Titulo>
          <Texto>Saldo inicial: {formatearDinero(crearMoneda(cuenta.moneda, cuenta.saldoInicial))}</Texto>
          {cuenta.tasaAnualPorCiento !== undefined && (
            <Texto muted>
              Con una tasa del {cuenta.tasaAnualPorCiento}% al año podrías generar ~
              {formatearDinero(estimacionAnual(crearMoneda(cuenta.moneda, cuenta.saldoInicial), cuenta.tasaAnualPorCiento))}{' '}
              al año. Es una estimación de apoyo: las tasas suelen ser bajas y el cálculo
              rara vez coincide con lo que paga el banco. Nunca se suma a tu saldo.
            </Texto>
          )}
          {cuenta.montoMinimo !== undefined && (
            <Texto muted>Monto mínimo: {formatearDinero(crearMoneda(cuenta.moneda, cuenta.montoMinimo))}</Texto>
          )}
        </Pressable>
      ))}
      <Boton onPress={() => router.push('/ingresos')}>Ingresos</Boton>
      <Boton onPress={() => router.push('/gastos')}>Gastos</Boton>
      <Boton onPress={() => router.push('/tarjetas')}>Tarjetas</Boton>
      <Boton onPress={() => router.push('/categorias')} variante="secundario">
        Categorías
      </Boton>
      <Boton onPress={() => router.push('/cuenta')} variante="secundario">
        Nueva cuenta
      </Boton>
      <Boton onPress={() => router.push('/auth')} variante="secundario">
        Tu cuenta (auth)
      </Boton>
    </Pantalla>
  );
}