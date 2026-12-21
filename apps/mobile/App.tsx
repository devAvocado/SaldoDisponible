import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { saludoDesdeDominio } from '@saldo-disponible/domain';
import { servicioAuth } from './src/auth';
import type { EstadoSesion, ResultadoAutenticacion } from '@saldo-disponible/auth';
import {
  Aviso,
  Boton,
  CampoTexto,
  Formulario,
  Pantalla,
  Titulo,
  Texto,
} from './src/ui/primitivas';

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
    <Pantalla>
      <Titulo>{saludoDesdeDominio()}</Titulo>
      {!servicioAuth && (
        <Texto muted>
          Para compartir con otra persona falta configurar Supabase en el .env de la app (los
          nombres de las variables están en .env.example). Puedes seguir usando la app sin cuenta.
        </Texto>
      )}
      {servicioAuth && estado === 'sinSesion' && (
        <Formulario>
          <CampoTexto placeholder="Tu correo" value={correo} onChangeText={setCorreo} keyboardType="email-address" />
          <CampoTexto
            placeholder="Tu contraseña (mínimo 6 caracteres)"
            value={contrasena}
            onChangeText={setContrasena}
            secureTextEntry
          />
          {resultado?.tipo === 'pendienteConfirmacion' && (
            <Texto muted>
              Cuenta creada para {resultado.correo}. Abre tu correo y confirma la cuenta para
              poder iniciar sesión.
            </Texto>
          )}
          {resultado?.tipo === 'error' && (
            <Aviso>
              {resultado.mensaje.detalle
                ? `${resultado.mensaje.titulo}\n${resultado.mensaje.detalle}`
                : resultado.mensaje.titulo}
            </Aviso>
          )}
          <Boton onPress={() => autenticar('registrar')}>Crear cuenta</Boton>
          <Boton onPress={() => autenticar('iniciarSesion')} variante="secundario">
            Iniciar sesión
          </Boton>
        </Formulario>
      )}
      {servicioAuth && estado === 'logueado' && (
        <Formulario>
          <Texto muted>
            {correoActivo
              ? `Tu cuenta está activa en este dispositivo (${correoActivo}).`
              : 'Tu cuenta está activa en este dispositivo.'}
          </Texto>
          <Boton onPress={cerrarSesion} variante="secundario">
            Cerrar sesión
          </Boton>
        </Formulario>
      )}
      <StatusBar style="auto" />
    </Pantalla>
  );
}