import { useColorScheme } from 'react-native';
import type { RolColor, VarianteTema } from '@saldo-disponible/design-tokens';
import { obtenerTema } from '@saldo-disponible/design-tokens';

export function usarTema(): Record<RolColor, string> {
  const variante: VarianteTema = useColorScheme() === 'dark' ? 'oscuro' : 'claro';
  return obtenerTema(variante);
}