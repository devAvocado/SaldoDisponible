# SaldoDisponible

App de finanzas personales para Costa Rica: registra ingresos y gastos, presupuestos,
ahorros y saldos, y responde la pregunta que importa — *"¿puedo comprar esto?"* — sin
depender de la conexión. **Local-first y open source (MIT)**: los datos son tuyos y los
cálculos corren en tu dispositivo, nunca en un servidor. Moneda única: colones
costarricenses (₡), siempre enteros sin céntimos.

Las apps móviles (Expo/React Native) y web (Angular) son **delgadas**: comparten un único
dominio TypeScript con las reglas de negocio puras, escritas una sola vez. La especificación
funcional vive en [`Features.md`](./Features.md); las decisiones de arquitectura y stack, en
[`AGENTS.md`](./AGENTS.md).

## Arquitectura (hexagonal)

El dominio es el núcleo puro: sin UI, sin storage y sin identidad de usuarios. El storage se
consume a través de contratos (puertos) con adapters intercambiables; el backend es tonto
(auth + persistencia + relay de sync, cero lógica de negocio):

```mermaid
flowchart TB
    subgraph Apps["Apps (delgadas)"]
        MOBILE["apps/mobile<br/>Expo · offline-first"]
        WEB["apps/web<br/>Angular · solo online"]
    end

    subgraph Packages["Paquetes compartidos"]
        DOMAIN["packages/domain<br/>Reglas puras TS ⚠️<br/>(sin UI, sin storage, sin identidad)"]
        STORAGE["packages/storage<br/>Contratos (puertos):<br/>LocalStore · OnlineAdapter<br/>registry.ts + suite de conformidad"]
    end

    subgraph Adapters["Adapters de storage"]
        SQLITE["SQLite local (expo-sqlite)"]
        SUPA["Supabase (plan futuro)<br/>PostgREST + Auth + RLS por libro"]
    end

    MOBILE --> DOMAIN
    MOBILE --> STORAGE
    WEB --> DOMAIN
    WEB --> STORAGE
    STORAGE -->|LocalStore| SQLITE
    STORAGE -->|OnlineAdapter| SUPA
```

El monorepo (pnpm workspaces):

```
packages/domain/    # reglas puras TS + tests (sin dependencias de UI ni de storage)
packages/storage/   # contratos + adapters
packages/storage/adapters/<nombre>/   # un adapter por backend, seleccionable vía storage.config.json
apps/mobile/        # Expo (React Native)
apps/web/           # Angular
```

## Offline-first en el móvil

Toda escritura va primero al SQLite local; sin conexión la app funciona al 100% (con
`storage.config.json` sin sección `online`). Los cambios pendientes se encolan y se push
cuando hay señal; el pull corre al abrir la app o entrar a primer plano:

```mermaid
flowchart LR
    A["Escritura del usuario<br/>(gasto, ahorro, ...)"] --> B[("SQLite local<br/>siempre actual")]
    B --> C["Cola de cambios<br/>pendientes"]
    C -->|"push al reconectar"| S[("Servicio online<br/>(cuando exista)")]
    E["Abrir app /<br/>primer plano"] -->|"pull desde<br/>last_synced_at"| B
    S -.->|"datos de pareja,<br/>si hay conexión"| B
```

## Estado de sync en modo pareja

Con dos miembros el estado de sync no es un bit: se maneja por libro con dos timestamps.
El server solo guarda un campo barato por libro, así que "¿me faltan datos de pareja?" es
una sola comparación, sin escaneo por registro:

```mermaid
flowchart LR
    subgraph Local["Store local"]
        P["Libro personal<br/>siempre actual (offline)"]
        J["Libro conjunto<br/>last_synced_at"]
        Q["Cola de cambios<br/>pendientes (>0 = sin subir)"]
    end
    subgraph Server["Servicio online"]
        R["Libro conjunto<br/>last_change_at<br/>(máximo de updated_at)"]
    end
    J -- "server.last_change_at > local.last_synced_at → faltan datos de pareja" --> R
```

La UI muestra el estado por zona (al día / snapshot con fecha visible / *n* cambios
pendientes de push) y cada zona se comporta de forma independiente: los datos personales
funcionan sin conexión, los de pareja necesitan señal y lo comunican con un banner de apoyo.        
