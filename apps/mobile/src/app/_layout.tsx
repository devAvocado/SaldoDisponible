import { useEffect } from 'react';
import { AppState } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { servicioAuth } from '@/auth';
import { cicloSincronizacion } from '@/sync';

export default function Layout() {
  useEffect(() => {
    servicioAuth?.iniciarRefrescoAutomatico();
    // Ciclo de sync al abrir la app (pull al abrir, fire-and-forget): sin
    // adapter online es un no-op puro.
    void cicloSincronizacion();
    const suscripcion = AppState.addEventListener('change', (estadoApp) => {
      if (estadoApp === 'active') {
        servicioAuth?.iniciarRefrescoAutomatico();
        // Mismo patrón que el refresco de tokens: en background (AC2 de
        // HU-108), con reintento en el siguiente primer plano.
        void cicloSincronizacion();
      } else if (estadoApp === 'background') {
        servicioAuth?.detenerRefrescoAutomatico();
      }
    });
    return () => {
      suscripcion.remove();
    };
  }, []);

  return (
    <>
      <Stack screenOptions={{ headerShown: false }} />
      <StatusBar style="auto" />
    </>
  );
}