import { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { crearCuenta, crearMoneda, crearTarjeta } from '@saldo-disponible/domain';
import type { Currency, TipoDeTarjeta } from '@saldo-disponible/domain';
import type { Cuenta } from '@saldo-disponible/storage';
import { LIBRO_ID, nuevaId, ahoraEnMs, store } from '@/storage';
import { parsearMonto } from '@/dinero';
import { Aviso, Boton, CampoTexto, Formulario, Pantalla, Titulo, Texto } from '@/ui/primitivas';
import { ESPACIADO } from '@saldo-disponible/design-tokens';

const DIAS_DE_CORTE = Array.from({ length: 28 }, (_, indice) => indice + 1);

const TEXTO_APOYO_CORTE =
  'El día de corte se elige entre el 1 y el 28 para que sea válido en cualquier mes: febrero no siempre tiene más de 28 días. El día exacto de tu corte real lo marca el banco; aquí guardamos el día que usas como referencia.';

function parsearEnteroNoNegativo(texto: string): number | null {
  const limpio = texto.trim();
  if (limpio === '') {
    return null;
  }
  const valor = Number(limpio);
  return Number.isSafeInteger(valor) && valor >= 0 ? valor : null;
}

export default function Tarjeta() {
  const parametros = useLocalSearchParams();
  const id = typeof parametros['id'] === 'string' ? parametros['id'] : undefined;
  const editando = id !== undefined;

  const [nombre, setNombre] = useState('');
  const [tipo, setTipo] = useState<TipoDeTarjeta>('credito');
  const [moneda, setMoneda] = useState<Currency>('CRC');
  const [textoLimite, setTextoLimite] = useState('');
  const [textoGracia, setTextoGracia] = useState('');
  const [diaDeCorte, setDiaDeCorte] = useState(15);
  const [cuentas, setCuentas] = useState<readonly Cuenta[]>([]);
  const [cuentaId, setCuentaId] = useState<string | null>(null);
  const [textoNombreCuentaNueva, setTextoNombreCuentaNueva] = useState('');
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!editando) {
      store
        .obtenerCuentasPorLibro(LIBRO_ID)
        .then((lista) => {
          setCuentas(lista);
          setCuentaId(lista[0]?.id ?? null);
          setCargando(false);
        })
        .catch(() => {
          setError('No pudimos leer tus cuentas de este dispositivo. Inténtalo de nuevo al abrir la app.');
          setCargando(false);
        });
      return;
    }
    Promise.all([
      store.obtenerTarjetasPorLibro(LIBRO_ID),
      store.obtenerCuentasPorLibro(LIBRO_ID),
    ])
      .then(([listaTarjetas, listaCuentas]) => {
        const existente = listaTarjetas.find((tarjeta) => tarjeta.id === id);
        if (existente === undefined) {
          setError('La tarjeta que quieres editar ya no está en este dispositivo.');
          return;
        }
        setCuentas(listaCuentas);
        setNombre(existente.nombre);
        setTipo(existente.tipo);
        setMoneda(existente.moneda);
        setTextoLimite(existente.limite === null ? '' : String(existente.limite));
        setTextoGracia(existente.diasDeGracia === null ? '' : String(existente.diasDeGracia));
        setDiaDeCorte(existente.diaDeCorte);
        setCuentaId(existente.cuentaId);
      })
      .catch(() => {
        setError('No pudimos leer la tarjeta de este dispositivo. Inténtalo de nuevo.');
      })
      .finally(() => setCargando(false));
  }, [editando, id]);

  const cuentaActual = cuentaId === null ? undefined : cuentas.find((existente) => existente.id === cuentaId);

  async function guardar() {
    if (nombre.trim() === '') {
      setError('La tarjeta necesita un nombre.');
      return;
    }
    const limite = textoLimite.trim() === '' ? null : parsearMonto(textoLimite, moneda);
    const gracia = textoGracia.trim() === '' ? null : parsearEnteroNoNegativo(textoGracia);
    if (tipo === 'credito') {
      if (limite === null) {
        setError(
          moneda === 'CRC'
            ? 'El límite de crédito debe ser un entero de colones mayor o igual a cero.'
            : 'El límite de crédito debe ser un monto válido en dólares mayor o igual a cero.',
        );
        return;
      }
      if (gracia === null) {
        setError('Los días de gracia deben ser un entero mayor o igual a cero.');
        return;
      }
    }
    const actualizadoEn = ahoraEnMs();
    try {
      let cuentaIdFinal: string | undefined;
      if (tipo === 'debito') {
        if (cuentaActual !== undefined) {
          cuentaIdFinal = cuentaActual.id;
        } else {
          const nombreCuenta = textoNombreCuentaNueva.trim();
          if (nombreCuenta === '') {
            setError(
              'La tarjeta de débito se liga a una cuenta. Selecciona una de la lista o escribe el nombre de una cuenta nueva (su saldo inicial será 0).',
            );
            return;
          }
          const cuentaNueva = crearCuenta(
            nuevaId(),
            nombreCuenta,
            crearMoneda(moneda, 0),
            undefined,
            undefined,
            actualizadoEn,
          );
          await store.guardarCuenta({
            id: cuentaNueva.id,
            libroId: LIBRO_ID,
            nombre: cuentaNueva.nombre,
            moneda,
            saldoInicial: 0,
            actualizadoEn,
          });
          cuentaIdFinal = cuentaNueva.id;
        }
      }
      const tarjeta = crearTarjeta(
        id ?? nuevaId(),
        nombre.trim(),
        tipo,
        moneda,
        diaDeCorte,
        tipo === 'credito' && limite !== null ? crearMoneda(moneda, limite) : undefined,
        tipo === 'credito' && gracia !== null ? gracia : undefined,
        cuentaIdFinal,
        actualizadoEn,
      );
      await store.guardarTarjeta({
        id: tarjeta.id,
        libroId: LIBRO_ID,
        nombre: tarjeta.nombre,
        tipo: tarjeta.tipo,
        moneda: tarjeta.moneda,
        diaDeCorte: tarjeta.diaDeCorte,
        limite: tarjeta.limiteCredito?.amount ?? null,
        diasDeGracia: tarjeta.diasDeGracia ?? null,
        cuentaId: tarjeta.cuentaId ?? null,
        actualizadoEn: tarjeta.actualizadoEn,
      });
      router.back();
    } catch {
      setError('No pudimos guardar la tarjeta en este dispositivo. Inténtalo de nuevo.');
    }
  }

  return (
    <Pantalla>
      <Titulo>{editando ? 'Editar tarjeta' : 'Nueva tarjeta'}</Titulo>
      <Cargando cargando={cargando} />
      {error !== null && <Aviso>{error}</Aviso>}
      <Formulario>
        <CampoTexto placeholder="Nombre de la tarjeta" value={nombre} onChangeText={setNombre} />
        <Texto muted>Tipo de tarjeta</Texto>
        <View style={{ flexDirection: 'row', gap: ESPACIADO.md }}>
          <Boton
            onPress={() => setTipo('credito')}
            variante={tipo === 'credito' ? 'primario' : 'secundario'}
          >
            Crédito
          </Boton>
          <Boton
            onPress={() => setTipo('debito')}
            variante={tipo === 'debito' ? 'primario' : 'secundario'}
          >
            Débito
          </Boton>
        </View>
        <Texto muted>Moneda de la tarjeta</Texto>
        <View style={{ flexDirection: 'row', gap: ESPACIADO.md }}>
          <Boton
            onPress={() => setMoneda('CRC')}
            variante={moneda === 'CRC' ? 'primario' : 'secundario'}
          >
            ₡ colones
          </Boton>
          <Boton
            onPress={() => setMoneda('USD')}
            variante={moneda === 'USD' ? 'primario' : 'secundario'}
          >
            $ dólares
          </Boton>
        </View>
        {tipo === 'credito' && (
          <>
            <CampoTexto
              placeholder={moneda === 'CRC' ? 'Límite de crédito en colones' : 'Límite de crédito en dólares'}
              value={textoLimite}
              onChangeText={setTextoLimite}
              keyboardType="default"
            />
            <CampoTexto placeholder="Días de gracia" value={textoGracia} onChangeText={setTextoGracia} />
          </>
        )}
        {tipo === 'debito' && (
          <>
            <Texto muted>Cuenta que liga la tarjeta</Texto>
            {cuentas.length > 0 && (
              <View style={{ gap: ESPACIADO.xs }}>
                {cuentas.map((cuentaDisponible) => (
                  <Boton
                    key={cuentaDisponible.id}
                    onPress={() => setCuentaId(cuentaDisponible.id)}
                    variante={cuentaDisponible.id === cuentaId ? 'primario' : 'secundario'}
                  >
                    {cuentaDisponible.nombre}
                  </Boton>
                ))}
              </View>
            )}
            {cuentaActual === undefined && (
              <CampoTexto
                placeholder="Nombre de la cuenta nueva (saldo inicial 0)"
                value={textoNombreCuentaNueva}
                onChangeText={setTextoNombreCuentaNueva}
              />
            )}
          </>
        )}
        <Texto muted>Día de corte</Texto>
        <View style={{ flexWrap: 'wrap', gap: ESPACIADO.xs }}>
          {DIAS_DE_CORTE.map((dia) => (
            <Boton
              key={dia}
              onPress={() => setDiaDeCorte(dia)}
              variante={diaDeCorte === dia ? 'primario' : 'secundario'}
            >
              {dia}
            </Boton>
          ))}
        </View>
        <Texto muted>{TEXTO_APOYO_CORTE}</Texto>
        <Boton onPress={() => void guardar()}>Guardar tarjeta</Boton>
      </Formulario>
    </Pantalla>
  );
}

function Cargando({ cargando }: { cargando: boolean }) {
  if (!cargando) {
    return null;
  }
  return <Texto muted>Cargando la tarjeta…</Texto>;
}
