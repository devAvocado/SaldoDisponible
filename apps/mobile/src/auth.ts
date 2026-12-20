import 'expo-sqlite/localStorage/install';
import { crearServicioAuth } from '@saldo-disponible/auth';
import type { ServicioAutenticacion } from '@saldo-disponible/auth';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const servicioAuth: ServicioAutenticacion | null =
  url && anonKey ? crearServicioAuth({ url, anonKey }) : null;