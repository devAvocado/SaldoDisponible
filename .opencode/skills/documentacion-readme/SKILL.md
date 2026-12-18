---
name: Documentación por README
description: Escribir y mantener documentación del proyecto con un README.md por carpeta y cero comentarios en el código. Usar al crear o modificar código, al escribir docs, al añadir una carpeta nueva al monorepo, o al revisar un cambio antes de commitearlo.
---

# Documentación por README (cero comentarios en el código)

El código se documenta con README por carpeta, no con comentarios. Motivo: los
comentarios desactualizados engañan a IAs y humanos; un README que se actualiza
en el mismo commit del código no puede quedar mentir.

## Reglas de oro

1. **Cero comentarios en el código.** Nada de `//`, `/* */`, JSDoc/TSDoc ni
   `<!-- -->` en templates. Excepción única: los comentarios decorativos de
   boilerplate que trae un generador de scaffold (p. ej. banners de Angular) se
   quedan como están; no se agregan comentarios nuevos sobre ellos.
2. **Un `README.md` por carpeta con código propio:** raíz del repo, cada
   `packages/<nombre>`, cada `apps/<nombre>`, y subcarpetas cuando acumulen
   lógica propia (p. ej. `packages/storage/adapters/<nombre>/`). Carpetas de
   assets, estáticos o generadas por el framework NO llevan README.
3. **El README es el resumen; el código es el detalle.** El README da el mapa,
   las decisiones y las reglas; el detalle se lee en el código. Nunca copiar el
   código a prosa ni describir línea por línea.
4. **Todo cambio de código actualiza el README de su carpeta en el mismo commit.**
   Si se toca una regla ⚠️, un contrato o una decisión, el README correspondiente
   cambia junto con el código. Sin excepciones.
5. **El código debe ser autoexplicativo por nombres.** Si una función necesita un
   comentario para entenderse, se renombra o se extrae, no se comenta.

## Plantilla del README de una carpeta

```markdown
# <nombre de la carpeta>

<1-2 frases: qué es esta carpeta y para qué sirve.>

## Qué contiene

<lista de archivos/subcarpetas con una línea de qué hace cada uno.>

## Decisiones y reglas

<las decisiones de producto/arquitectura que viven aquí y por qué. Las reglas ⚠️
se transcriben literalmente de Features.md con su texto, nunca parafraseadas.>

## Contrato / interfaz pública

<qué exporta esta carpeta y cómo se consume desde afuera. Solo lo necesario
para que otra carpeta (o IA) use el paquete sin leer todo el código.>

## Qué NO va aquí

<frontera con otras capas: p. ej. "el dominio no conoce identidad ni storage",
"los rates son infra del adapter, nunca del dominio".>
```

## Dónde va la información que normalmente se comentaría

| Lo que sería un comentario | dónde va ahora |
|---|---|
| Por qué existe una función/decisión | README de su carpeta, sección "Decisiones y reglas" |
| Una regla ⚠️ que el código implementa | README + referencia a Features.md (texto literal) |
| Caveats de adapters (p. ej. Mongo guarda dinero como Long) | README del adapter |
| TODO / trabajo pendiente | `Todo.md` / `Backlog.md`, nunca en el código |
| Cómo verificar / comandos | README de la carpeta o `AGENTS.md` (lo global) |

## Casos borde

- **Archivos generated por el framework** (dist/, .angular/, node_modules/): no
  se documentan ni se comentan; el README de la carpeta los ignora.
- **Código de terceros** (scaffolds de Expo/Angular): se documenta en el README
  lo que se modificó y por qué; el original se deja como viene.
- **Carpetas nuevas sin README:** si se crea una carpeta con código, el commit
  debe incluir su README (la skill lo exige al cerrar cualquier tarea).

## Antes de dar una tarea por terminada, verificar

1. `grep` de comentarios en los archivos tocados (`//`, `/*`, `<!--`, `*` en
   JSDoc) — cero comentarios nuevos introducidos.
2. README de cada carpeta tocada actualizado en el mismo commit.
3. README de la raíz del repo sigue reflejando la estructura del monorepo.
