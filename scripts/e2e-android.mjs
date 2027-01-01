import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const PUERTO = 8081;
const TIMEOUT_ARRANQUE_MS = 90_000;
const INTERVALO_MS = 500;
const GRACIA_MORTE_MS = 5_000;
const MAX_LINEAS_LOG = 40;

const RAIZ = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const MOBILE = path.join(RAIZ, 'apps', 'mobile');

function puertoAbierto(puerto) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: '127.0.0.1', port: puerto });
    socket.setTimeout(1_000);
    const cerrarCon = (valor) => {
      socket.destroy();
      resolve(valor);
    };
    socket.on('connect', () => cerrarCon(true));
    socket.on('error', () => cerrarCon(false));
    socket.on('timeout', () => cerrarCon(false));
  });
}

function dormir(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function esperarSync(ms) {
  const buffer = new Int32Array(new SharedArrayBuffer(4));
  Atomics.wait(buffer, 0, 0, ms);
}

function matarGrupo(pid) {
  if (!pid) return;
  try {
    process.kill(-pid, 'SIGTERM');
  } catch {
    return;
  }
  const inicio = Date.now();
  while (Date.now() - inicio < GRACIA_MORTE_MS) {
    let vivo = false;
    try {
      process.kill(-pid, 0);
      vivo = true;
    } catch {}
    if (!vivo) break;
    esperarSync(250);
  }
  try {
    process.kill(-pid, 'SIGKILL');
  } catch {}
}

function levantarServidor() {
  const servidor = {
    pid: undefined,
    lineas: [],
    muerto: false,
    codigoDeSalida: null,
  };
  const hijo = spawn('npx', ['expo', 'start'], {
    cwd: MOBILE,
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  servidor.pid = hijo.pid;
  const registrar = (chunk) => {
    const texto = chunk.toString();
    for (const linea of texto.split('\n')) {
      if (linea.trim().length > 0) servidor.lineas.push(linea);
    }
    if (servidor.lineas.length > MAX_LINEAS_LOG * 2) {
      servidor.lineas.splice(0, servidor.lineas.length - MAX_LINEAS_LOG);
    }
  };
  hijo.stdout.on('data', registrar);
  hijo.stderr.on('data', registrar);
  hijo.on('exit', (codigo, senal) => {
    servidor.muerto = true;
    servidor.codigoDeSalida = senal ?? codigo;
  });
  hijo.on('error', (error) => {
    servidor.muerto = true;
    servidor.codigoDeSalida = error.message;
    servidor.lineas.push(`npx no pudo spawnear el proceso: ${error.message}`);
  });
  return servidor;
}

async function esperarServidor(servidor) {
  const inicio = Date.now();
  while (Date.now() - inicio < TIMEOUT_ARRANQUE_MS) {
    if (servidor.muerto) return false;
    if (await puertoAbierto(PUERTO)) return true;
    await dormir(INTERVALO_MS);
  }
  return false;
}

function leerAppIdAndroid() {
  const ruta = path.join(MOBILE, 'app.json');
  let contenido;
  try {
    contenido = JSON.parse(fs.readFileSync(ruta, 'utf8'));
  } catch (error) {
    console.error('ERROR EXPLÍCITO: no se pudo leer apps/mobile/app.json para el appId del reset de datos.');
    console.error(`Motivo: ${error.message}. El appId del dev build se lee de ahí (fuente única del package Android).`);
    process.exit(1);
  }
  const appId = contenido.expo?.android?.package;
  if (typeof appId !== 'string' || appId.trim().length === 0) {
    console.error('ERROR EXPLÍCITO: apps/mobile/app.json no tiene expo.android.package (el appId del dev build).');
    console.error('Sin ese appId el asistente no puede resetear los datos de la app entre corridas y las cuentas del flow se acumularían en el dispositivo.');
    process.exit(1);
  }
  return appId;
}

function listarDispositivos() {
  let lista;
  try {
    lista = spawnSync('adb', ['devices'], { encoding: 'utf8' });
  } catch {
    console.warn(
      'Aviso: adb no está disponible en este shell; se continua sin el puente USB ni el reset de datos de la app. Si el teléfono corre el dev build en localhost:8081 sin el puente, verás "no puede cargar el script". Comando manual: adb reverse tcp:8081 tcp:8081.',
    );
    return [];
  }
  if (lista.error?.code === 'ENOENT') {
    console.warn(
      'Aviso: adb no está en el PATH; se continua sin el puente USB ni el reset de datos de la app (el teléfono en localhost:8081 no podrá cargar el bundle y los datos se acumularán entre corridas). Comando manual: adb reverse tcp:8081 tcp:8081.',
    );
    return [];
  }
  return (lista.stdout ?? '')
    .split('\n')
    .slice(1)
    .map((linea) => linea.trim().split(/\s+/))
    .filter(([serial, estado]) => serial && estado === 'device')
    .map(([serial]) => serial);
}

function puentearUsb(dispositivos) {
  if (dispositivos.length === 0) {
    console.warn('Aviso: no hay dispositivos conectados vía adb; se continua sin el puente USB.');
    return;
  }
  for (const serial of dispositivos) {
    const resultado = spawnSync('adb', ['-s', serial, 'reverse', 'tcp:8081', 'tcp:8081'], {
      encoding: 'utf8',
    });
    if (resultado.status === 0) {
      console.log(`Puente USB listo para ${serial}: localhost:8081 del dispositivo → puerto ${PUERTO} de la máquina.`);
    } else {
      console.warn(
        `Aviso: adb reverse falló para ${serial} (${resultado.stderr?.trim() || resultado.error?.message}); se continua.`,
      );
    }
  }
}

function resetearDatosDeApp(dispositivos, appId) {
  if (dispositivos.length === 0) {
    console.warn(
      'Aviso: no hay dispositivos conectados vía adb; se continua sin el reset de datos de la app (los datos del dispositivo se acumularán entre corridas).',
    );
    return;
  }
  for (const serial of dispositivos) {
    const detenido = spawnSync('adb', ['-s', serial, 'shell', 'am', 'force-stop', appId], {
      encoding: 'utf8',
    });
    const limpiado = spawnSync('adb', ['-s', serial, 'shell', 'pm', 'clear', appId], {
      encoding: 'utf8',
    });
    if (limpiado.status === 0) {
      console.log(
        `Datos de la app reseteados en ${serial} (pm clear ${appId}): el SQLite local arranca vacío en cada corrida y no se acumulan cuentas duplicadas.`,
      );
    } else {
      console.warn(
        `Aviso: pm clear falló para ${serial} (${limpiado.stderr?.trim() || limpiado.error?.message || detenido.stderr?.trim()}); se continua — si la app no está instalada, el flow de Maestro dará el error real.`,
      );
    }
  }
}

let servidorActivo = null;

for (const senal of ['SIGINT', 'SIGTERM']) {
  process.on(senal, () => {
    if (servidorActivo) matarGrupo(servidorActivo.pid);
    process.exit(senal === 'SIGINT' ? 130 : 143);
  });
}

async function main() {
  if (await puertoAbierto(PUERTO)) {
    console.log(
      `Hay un servidor de desarrollo escuchando en el puerto ${PUERTO}: se reutiliza y no se levanta uno segundo.`,
    );
  } else {
    console.log(
      `No hay servidor de desarrollo en el puerto ${PUERTO}: se levanta uno con "npx expo start" en apps/mobile (esperando hasta ${TIMEOUT_ARRANQUE_MS / 1000} segundos).`,
    );
    const servidor = levantarServidor();
    servidorActivo = servidor;
    const listo = await esperarServidor(servidor);
    if (!listo) {
      const motivo = servidor.muerto
        ? `el proceso de Expo murió (salida: ${servidor.codigoDeSalida}) antes de que el puerto respondiera`
        : `el puerto ${PUERTO} no respondió en ${TIMEOUT_ARRANQUE_MS / 1000} segundos`;
      console.error('ERROR EXPLÍCITO: no se pudo levantar el servidor de desarrollo (Expo/Metro).');
      console.error(`Motivo: ${motivo}.`);
      if (servidor.lineas.length > 0) {
        console.error('Últimas líneas de la salida del servidor:');
        for (const linea of servidor.lineas.slice(-MAX_LINEAS_LOG)) {
          console.error(`  ${linea}`);
        }
      }
      console.error('Para ver el error completo: cd apps/mobile && npx expo start (manual).');
      matarGrupo(servidor.pid);
      process.exit(1);
    }
    console.log(`Servidor de desarrollo listo en el puerto ${PUERTO}.`);
  }

  const dispositivos = listarDispositivos();
  puentearUsb(dispositivos);
  resetearDatosDeApp(dispositivos, leerAppIdAndroid());

  const resultado = spawnSync('maestro', ['test', '.maestro'], {
    cwd: MOBILE,
    stdio: 'inherit',
  });

  if (resultado.error) {
    if (resultado.error.code === 'ENOENT') {
      console.error('ERROR EXPLÍCITO: el comando "maestro" no está en el PATH de este shell.');
      console.error(
        'Instalalo con el script oficial y añadí ~/.maestro/bin al PATH del shell desde donde se corre el flow o se commitea (prerequisito en apps/mobile/README.md).',
      );
    } else {
      console.error(`ERROR EXPLÍCITO: no se pudo ejecutar maestro: ${resultado.error.message}`);
    }
    if (servidorActivo) matarGrupo(servidorActivo.pid);
    process.exit(1);
  }

  const exito = resultado.status === 0;
  if (servidorActivo) {
    matarGrupo(servidorActivo.pid);
    console.log('El servidor de desarrollo lo levantó este script: se detuvo al terminar.');
  }
  process.exit(exito ? 0 : 1);
}

await main();