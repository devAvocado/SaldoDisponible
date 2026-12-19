# scripts

Gates de verificación del monorepo que no son tests ni build: comprobaciones que
fallan si el repo viola una regla de `AGENTS.md`. Se corren desde la raíz.

## Qué contiene

- `check-secretos.mjs` — detecta archivos `.env` trackeados por git (`git ls-files`)
  y falla (exit 1) si encuentra alguno. La única excepción es la plantilla
  `.env.example` (solo nombres de variables, sin valores). Codifica la regla de
  "Secretos y configuración sensible" de `AGENTS.md`: ningún secreto se commitea;
  los `.env` reales los ignora `.gitignore` en todo el monorepo.

## Decisiones y reglas

- Autocontenido con Node, cero dependencias: se ejecuta con
  `node scripts/check-secretos.mjs` o `pnpm check:secretos` desde la raíz.
- Forma parte del flujo de verificación documentado en `AGENTS.md`
  ("Convenciones del repo"): se corre después de los tests y antes de cualquier
  commit, así un secreto trackeado falla el flujo y no llega al repositorio.
- Solo inspecciona el estado de git (qué está trackeado); no lee ni valida el
  contenido de los archivos. Un `.env` ignorado por `.gitignore` no dispara el
  check porque no está trackeado.

## Contrato / interfaz pública

- Se invoca desde la raíz del repo. Exit 0 si ningún `.env` está trackeado;
  exit 1 (con la lista de rutas) si los hay. Sin exports a otros paquetes.

## Qué NO va aquí

- Lógica de negocio o tests del dominio/storage: eso vive en `packages/`. Esta
  carpeta solo tiene gates de higiene del repo, nunca reglas de dinero.
