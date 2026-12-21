# @saldo-disponible/design-tokens

Tokens de la línea gráfica de la app (fuente de verdad: `Design.md` en la raíz del repo).
Los valores viven una sola vez aquí y las dos apps los consumen: móvil con constantes TS,
web con CSS variables generadas del mismo paquete.

## Qué contiene

- `src/tema.ts` — constantes TS: paleta dual (claro/oscuro por rol de color), espaciado
  y radios (escala base 4px), tipografía Inter con pesos 400/500/600/700 y el token de
  cifras tabulares para montos. Incluye `TEXTO_SOBRE_MARCA` (blanco sobre relleno de
  marca: el texto del botón primario y de su estado deshabilitado gris, Design.md §5).
- `css/variables.css` — las mismas paleta/escala como CSS variables (`--sd-*`) con el
  bloque oscuro conmutado por `prefers-color-scheme`. Lo consume la web.
- `test/tokens.test.ts` — las reglas de los tokens: la paleta cubre los 9 roles en las
  dos variantes con hex válido, los valores son los exactos de Design.md (verde manda,
  ámbar para gastos, rojo solo para error técnico), el espaciado es la escala 4px
  creciente, los radios son 8/12/16 y el CSS de web no se desincroniza de los tokens TS.

## Reglas

- Nunca duplicar un hex fuera de este paquete: si una pantalla necesita un color, usa un
  rol de la paleta.
- Cambiar la paleta se hace aquí y en `Design.md` en la misma edición; el test compara
  los valores exactos y falla si las dos fuentes se desincronizan con el CSS de web.
- El paquete se construye con `tsc` (mismo patrón que domain y auth) y sus tests corren
  con `node --test` dentro del runner del monorepo (`pnpm -r test`).
