export type VarianteTema = 'claro' | 'oscuro';

export type RolColor =
  | 'marca'
  | 'marcaPresionado'
  | 'marcaAcento'
  | 'gasto'
  | 'alertaTecnica'
  | 'superficie'
  | 'texto'
  | 'textoMuted'
  | 'borde';

export const PALETA: Record<RolColor, Record<VarianteTema, string>> = {
  marca: { claro: '#15803D', oscuro: '#22C55E' },
  marcaPresionado: { claro: '#116631', oscuro: '#1B9E4B' },
  marcaAcento: { claro: '#16A34A', oscuro: '#4ADE80' },
  gasto: { claro: '#B45309', oscuro: '#F59E0B' },
  alertaTecnica: { claro: '#B91C1C', oscuro: '#F87171' },
  superficie: { claro: '#F8FAFC', oscuro: '#0F172A' },
  texto: { claro: '#0F172A', oscuro: '#F1F5F9' },
  textoMuted: { claro: '#64748B', oscuro: '#94A3B8' },
  borde: { claro: '#E2E8F0', oscuro: '#334155' },
};

export const ESPACIADO = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  max: 48,
} as const;

export const RADIO = {
  chip: 8,
  control: 12,
  card: 16,
} as const;

export const FUENTE_WEB =
  "'Inter', ui-sans-serif, system-ui, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

export const FUENTE_MOVIL = 'Inter';

export const PESO = {
  regular: 400,
  media: 500,
  semibold: 600,
  bold: 700,
} as const;

export const CIFRAS_TABULARES = 'tabular-nums';

export const TEXTO_SOBRE_MARCA = '#FFFFFF';

export function obtenerTema(variante: VarianteTema): Record<RolColor, string> {
  const resultado = {} as Record<RolColor, string>;
  for (const rol of Object.keys(PALETA) as RolColor[]) {
    resultado[rol] = PALETA[rol][variante];
  }
  return resultado;
}