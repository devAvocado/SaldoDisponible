import { useEffect } from 'react';
import { AppState } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { servicioAuth } from '@/auth';

export default function Layout() {
  useEffect(() => {
    servicioAuth?.iniciarRefrescoAutomatico();
    const suscripcion = AppState.addEventListener('change', (estadoApp) => {
      if (estadoApp === 'active') {
        servicioAuth?.iniciarRefrescoAutomatico();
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