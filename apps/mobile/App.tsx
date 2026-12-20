import { useEffect, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { saludoDesdeDominio } from '@saldo-disponible/domain';
import { servicioAuth } from './src/auth';
import type { EstadoSesion, ResultadoAutenticacion } from '@saldo-disponible/auth';

export default function App() {
  const [estado, setEstado] = useState<EstadoSesion>('sinSesion');
  const [correo, setCorreo] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [resultado, setResultado] = useState<ResultadoAutenticacion | null>(null);
  const [correoActivo, setCorreoActivo] = useState<string | null>(null);

  useEffect(() => {
    const desuscribirSesion = servicioAuth?.observarSesion(setEstado);
    servicioAuth?.iniciarRefrescoAutomatico();
    const suscripcionAppState = AppState.addEventListener('change', (estadoApp) => {
      if (estadoApp === 'active') {
        servicioAuth?.iniciarRefrescoAutomatico();
      } else if (estadoApp === 'background') {
        servicioAuth?.detenerRefrescoAutomatico();
      }
    });
    return () => {
      desuscribirSesion?.();
      suscripcionAppState.remove();
    };
  }, []);

  async function autenticar(metodo: 'registrar' | 'iniciarSesion') {
    if (!servicioAuth) {
      return;
    }
    const respuesta =
      metodo === 'registrar'
        ? await servicioAuth.registrar(correo, contrasena)
        : await servicioAuth.iniciarSesion(correo, contrasena);
    setResultado(respuesta);
    if (respuesta.tipo === 'logueado') {
      setCorreoActivo(respuesta.correo);
      setCorreo('');
      setContrasena('');
    }
  }

  async function cerrarSesion() {
    await servicioAuth?.cerrarSesion();
    setResultado(null);
    setCorreoActivo(null);
    setCorreo('');
    setContrasena('');
  }

  return (
    <View style={styles.container}>
      <Text style={styles.saludo}>{saludoDesdeDominio()}</Text>
      {!servicioAuth && (
        <Text style={styles.notas}>
          Para compartir con otra persona falta configurar Supabase en el .env de la app (los
          nombres de las variables están en .env.example). Puedes seguir usando la app sin cuenta.
        </Text>
      )}
      {servicioAuth && estado === 'sinSesion' && (
        <View style={styles.formulario}>
          <TextInput
            style={styles.campo}
            placeholder="Tu correo"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            value={correo}
            onChangeText={setCorreo}
          />
          <TextInput
            style={styles.campo}
            placeholder="Tu contraseña (mínimo 6 caracteres)"
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry
            value={contrasena}
            onChangeText={setContrasena}
          />
          {resultado?.tipo === 'pendienteConfirmacion' && (
            <Text style={styles.notas}>
              Cuenta creada para {resultado.correo}. Abre tu correo y confirma la cuenta para
              poder iniciar sesión.
            </Text>
          )}
          {resultado?.tipo === 'error' && (
            <Text style={styles.error}>
              {resultado.mensaje.titulo}
              {'\n'}
              {resultado.mensaje.detalle}
            </Text>
          )}
          <Pressable style={styles.boton} onPress={() => autenticar('registrar')}>
            <Text style={styles.botonTexto}>Crear cuenta</Text>
          </Pressable>
          <Pressable style={styles.botonSecundario} onPress={() => autenticar('iniciarSesion')}>
            <Text style={styles.botonTextoSecundario}>Iniciar sesión</Text>
          </Pressable>
        </View>
      )}
      {servicioAuth && estado === 'logueado' && (
        <View style={styles.formulario}>
          <Text style={styles.notas}>
            {correoActivo
              ? `Tu cuenta está activa en este dispositivo (${correoActivo}).`
              : 'Tu cuenta está activa en este dispositivo.'}
          </Text>
          <Pressable style={styles.botonSecundario} onPress={cerrarSesion}>
            <Text style={styles.botonTextoSecundario}>Cerrar sesión</Text>
          </Pressable>
        </View>
      )}
      <StatusBar style="auto" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    padding: 24,
    gap: 12,
  },
  saludo: {
    fontSize: 18,
    fontWeight: '600',
  },
  notas: {
    fontSize: 14,
    color: '#555',
    lineHeight: 20,
  },
  error: {
    fontSize: 14,
    color: '#b00020',
    lineHeight: 20,
  },
  formulario: {
    gap: 12,
  },
  campo: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
  },
  boton: {
    backgroundColor: '#1a73e8',
    borderRadius: 8,
    padding: 12,
    alignItems: 'center',
  },
  botonSecundario: {
    backgroundColor: '#e8e8e8',
    borderRadius: 8,
    padding: 12,
    alignItems: 'center',
  },
  botonTexto: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  botonTextoSecundario: {
    color: '#333',
    fontSize: 16,
    fontWeight: '600',
  },
});