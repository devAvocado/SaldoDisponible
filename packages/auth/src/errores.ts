import type { CodigoError, DescripcionError, MensajeApoyo } from './tipos.ts';

const MENSAJES_LOCALES: Record<CodigoError, MensajeApoyo> = {
  datosInvalidos: {
    codigo: 'datosInvalidos',
    titulo: 'Faltan datos',
    detalle: 'Escribe tu correo y tu contraseña para continuar.',
  },
  contrasenaCorta: {
    codigo: 'contrasenaCorta',
    titulo: 'Contraseña muy corta',
    detalle: 'La contraseña necesita al menos 6 caracteres. No te preocupes, puedes intentarlo de nuevo.',
  },
  credencialesIncorrectas: {
    codigo: 'credencialesIncorrectas',
    titulo: 'Correo o contraseña incorrectos',
    detalle: 'Revisa si hay un error de escritura. Si no recuerdas la contraseña, crea una cuenta nueva.',
  },
  correoYaRegistrado: {
    codigo: 'correoYaRegistrado',
    titulo: 'Ya existe una cuenta con ese correo',
    detalle: 'Inicia sesión con ella, o recupera tu contraseña desde la app.',
  },
  correoNoConfirmado: {
    codigo: 'correoNoConfirmado',
    titulo: 'Confirma tu correo',
    detalle: 'Abre el correo que te enviamos y confirma la cuenta. Después inicia sesión.',
  },
  sinConexion: {
    codigo: 'sinConexion',
    titulo: 'Sin conexión',
    detalle: 'No pudimos hablar con el servicio. Tu información está segura; intenta de nuevo cuando tengas señal.',
  },
  proyectoPausado: {
    codigo: 'proyectoPausado',
    titulo: 'Servicio en pausa',
    detalle: 'El proyecto se pausó por inactividad (plan gratuito). Ábrelo de nuevo y se despierta solo; tus datos no se pierden.',
  },
  demasiadosIntentos: {
    codigo: 'demasiadosIntentos',
    titulo: 'Demasiados intentos',
    detalle: 'Espera un momento y vuelve a intentarlo. No pasa nada.',
  },
  desconocido: {
    codigo: 'desconocido',
    titulo: 'Algo inesperado ocurrió',
    detalle: 'Intenta de nuevo en unos minutos. Si persiste, cuéntanos qué estabas haciendo.',
  },
};

export function mensajeLocal(codigo: CodigoError): MensajeApoyo {
  return { ...MENSAJES_LOCALES[codigo]! };
}

export function mapearError(descripcion: DescripcionError | null | undefined): MensajeApoyo {
  if (!descripcion) {
    return mensajeLocal('desconocido');
  }
  const { estado, mensaje } = descripcion;
  if (estado === 429) {
    return mensajeLocal('demasiadosIntentos');
  }
  if (estado === 503) {
    return mensajeLocal('proyectoPausado');
  }
  if (/invalid login credentials/i.test(mensaje)) {
    return mensajeLocal('credencialesIncorrectas');
  }
  if (/email not confirmed/i.test(mensaje)) {
    return mensajeLocal('correoNoConfirmado');
  }
  if (/already registered/i.test(mensaje)) {
    return mensajeLocal('correoYaRegistrado');
  }
  if (/fetch failed|network|econnrefused|enotfound|timed? ?out/i.test(mensaje)) {
    return mensajeLocal('sinConexion');
  }
  return mensajeLocal('desconocido');
}