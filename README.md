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
consume a través de contratos (puertos) con adapters intercambiables: lo local es SQLite y la
DB online puede ser **cualquiera** — el proyecto trae adapters para **Postgres, MongoDB y SQL
Server**, y se selecciona uno en `storage.config.json`. El auth/membership vive en una capa
de infraestructura aparte (Supabase, futuro); cero lógica de negocio en el servidor:

```mermaid
flowchart TB
    subgraph Apps["Apps (delgadas)"]
        MOBILE["apps/mobile<br/>Expo · offline-first"]
        WEB["apps/web<br/>Angular · solo online"]
    end

    subgraph Packages["Paquetes compartidos"]
        DOMAIN["packages/domain<br/>Reglas puras TS ⚠️<br/>(sin UI, sin storage, sin identidad)"]
        STORAGE["packages/storage<br/>Contratos (puertos):<br/>LocalStore · OnlineAdapter<br/>registry.ts + suite de conformidad<br/>(el adapter se elige en storage.config.json)"]
    end

    subgraph Adapters["Adapters de storage (intercambiables)"]
        SQLITE["LocalStore<br/>SQLite (expo-sqlite)"]
        PG["OnlineAdapter<br/>postgres"]
        MONGO["OnlineAdapter<br/>mongo"]
        MSSQL["OnlineAdapter<br/>mssql"]
    end

    AUTH["Supabase (futuro, opcional)<br/>auth solo para compartir<br/>(pareja · sync entre dispositivos)"]

    MOBILE --> DOMAIN
    MOBILE --> STORAGE
    WEB --> DOMAIN
    WEB --> STORAGE
    STORAGE -->|LocalStore| SQLITE
    STORAGE -->|OnlineAdapter| PG
    STORAGE -->|OnlineAdapter| MONGO
    STORAGE -->|OnlineAdapter| MSSQL
    MOBILE -.->|auth| AUTH
    WEB -.->|auth| AUTH
```

La DB real se aprovisiona **por fuera** del proyecto: cada usuario trae la suya (o usa un
Postgres gestionado), y dentro del repo solo viven los adapters y la selección en el config.
Todos los adapters deben pasar la suite de conformidad — eso es lo que hace creíble el
"funciona con cualquier DB", no una promesa.

La app **funciona sin autenticarse**: el modo por defecto es una sola persona con su propia
DB (no hay identidad que verificar para conectar), y el auth (Supabase, futuro) solo se
requiere para compartir — Modo Pareja o sync entre dispositivos vía backend.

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
