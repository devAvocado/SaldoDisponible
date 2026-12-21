import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PALETA,
  ESPACIADO,
  RADIO,
  FUENTE_WEB,
  FUENTE_MOVIL,
  PESO,
  CIFRAS_TABULARES,
  TEXTO_SOBRE_MARCA,
  obtenerTema,
} from '../src/tema.ts';

const RAIZ_PAQUETE = join(import.meta.dirname, '..');
const variablesCss = readFileSync(join(RAIZ_PAQUETE, 'css', 'variables.css'), 'utf8');

function kebab(rol: string): string {
  return rol.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
}

function canal(hex: string, indice: number): number {
  return Number.parseInt(hex.slice(1 + indice * 2, 3 + indice * 2), 16);
}

const bloqueClaro = variablesCss.slice(
  variablesCss.indexOf(':root {'),
  variablesCss.indexOf('@media'),
);
const bloqueOscuro = variablesCss.slice(variablesCss.indexOf('@media'));

test('la paleta cubre los 9 roles en las dos variantes con hex válido', () => {
  const roles = Object.keys(PALETA);
  assert.equal(roles.length, 9);
  const hex = /^#[0-9A-F]{6}$/;
  for (const rol of roles) {
    const valores = PALETA[rol as keyof typeof PALETA];
    assert.match(valores.claro, hex);
    assert.match(valores.oscuro, hex);
  }
});

test('los valores de la paleta son los exactos de Design.md (verde manda, ámbar gasto, rojo técnico)', () => {
  assert.equal(PALETA.marca.claro, '#15803D');
  assert.equal(PALETA.marca.oscuro, '#22C55E');
  assert.equal(PALETA.marcaAcento.claro, '#16A34A');
  assert.equal(PALETA.marcaAcento.oscuro, '#4ADE80');
  assert.equal(PALETA.gasto.claro, '#B45309');
  assert.equal(PALETA.gasto.oscuro, '#F59E0B');
  assert.equal(PALETA.alertaTecnica.claro, '#B91C1C');
  assert.equal(PALETA.alertaTecnica.oscuro, '#F87171');
  assert.equal(PALETA.superficie.claro, '#F8FAFC');
  assert.equal(PALETA.superficie.oscuro, '#0F172A');
  assert.equal(PALETA.texto.claro, '#0F172A');
  assert.equal(PALETA.texto.oscuro, '#F1F5F9');
  assert.equal(PALETA.textoMuted.claro, '#64748B');
  assert.equal(PALETA.textoMuted.oscuro, '#94A3B8');
  assert.equal(PALETA.borde.claro, '#E2E8F0');
  assert.equal(PALETA.borde.oscuro, '#334155');
});

test('el verde presionado es más oscuro que el de marca en las dos variantes', () => {
  for (const variante of ['claro', 'oscuro'] as const) {
    const marca = PALETA.marca[variante];
    const presionado = PALETA.marcaPresionado[variante];
    assert.notEqual(marca, presionado);
    for (let i = 0; i < 3; i++) {
      assert.ok(canal(presionado, i) <= canal(marca, i));
    }
  }
});

test('el espaciado es la escala base 4px de Design.md, creciente', () => {
  const valores = Object.values(ESPACIADO);
  assert.deepEqual(valores, [4, 8, 12, 16, 24, 32, 48]);
  for (const valor of valores) {
    assert.equal(valor % 4, 0);
  }
});

test('los radios son 8 (chips), 12 (botones/inputs) y 16 (cards)', () => {
  assert.equal(RADIO.chip, 8);
  assert.equal(RADIO.control, 12);
  assert.equal(RADIO.card, 16);
});

test('la tipografía es Inter con pesos 400/500/600/700 y fallback de sistema en móvil', () => {
  assert.equal(FUENTE_MOVIL, 'Inter');
  assert.match(FUENTE_WEB, /^'Inter'/);
  assert.match(FUENTE_WEB, /system-ui/);
  assert.deepEqual(Object.values(PESO), [400, 500, 600, 700]);
  assert.equal(CIFRAS_TABULARES, 'tabular-nums');
});

test('obtenerTema devuelve el mapa completo de colores de la variante pedida', () => {
  const claro = obtenerTema('claro');
  const oscuro = obtenerTema('oscuro');
  assert.equal(Object.keys(claro).length, 9);
  assert.equal(claro.marca, PALETA.marca.claro);
  assert.equal(claro.textoMuted, PALETA.textoMuted.claro);
  assert.equal(oscuro.marca, PALETA.marca.oscuro);
  assert.equal(oscuro.borde, PALETA.borde.oscuro);
});

test('variables.css es la fuente visual para web y no se desincroniza de los tokens TS', () => {
  for (const rol of Object.keys(PALETA)) {
    const nombre = `--sd-color-${kebab(rol)}`;
    assert.match(bloqueClaro, new RegExp(`${nombre}: ${PALETA[rol as keyof typeof PALETA].claro};`));
    assert.match(bloqueOscuro, new RegExp(`${nombre}: ${PALETA[rol as keyof typeof PALETA].oscuro};`));
  }
  for (const [clave, valor] of Object.entries(ESPACIADO)) {
    assert.match(bloqueClaro, new RegExp(`--sd-espaciado-${kebab(clave)}: ${valor}px;`));
  }
  assert.match(bloqueClaro, /--sd-radio-chip: 8px;/);
  assert.match(bloqueClaro, /--sd-radio-control: 12px;/);
  assert.match(bloqueClaro, /--sd-radio-card: 16px;/);
  assert.match(bloqueClaro, /--sd-fuente: 'Inter'/);
  assert.match(bloqueClaro, /--sd-cifras-tabulares: tabular-nums;/);
  assert.equal(TEXTO_SOBRE_MARCA, '#FFFFFF');
  assert.match(bloqueClaro, new RegExp(`--sd-color-texto-sobre-marca: ${TEXTO_SOBRE_MARCA};`));
  assert.ok(bloqueOscuro.includes('@media (prefers-color-scheme: dark)'));
});