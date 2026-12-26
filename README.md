# Duckgeon Master 2 (`duckgeon-master-v2`)

Reescritura modular y profesional de la mesa virtual (VTT) D&D 5e con motor de dominio puro, rejilla dual (hexagonal/panal por defecto y cuadrada opcional), Konva Canvas 2D ligero para PCs antiguos (Core i3/i5), Appwrite 2.0 Zero-Leak y UI acoplable estilo WoW/MMO.

## Arquitectura por capas

- `src/engine/`: Motor puro y determinista (sin React, Next, Konva ni Appwrite). Incluye `IGridGeometry` (hex/cuadrada), A* con pesos/amenazas, LoS/cobertura, `ModuleRegistry` + `ModifierEffect`, Polyglot 2.0, economía en cobre, ítems data-driven, combate, permamuerte, narrativa Zero-Leak y packs Homebrew (`workshop/`).
- `src/infrastructure/appwrite/`: Configuración Appwrite 2.0 (`TablesDB`, transacciones ACID, `Realtime` con `Channel.tablesdb` + `Query`).
- `src/server/`: Servicios atómicos y rutas API (`/api/economy/*`, `/api/combat/*`, `/api/narrative/*`, `/api/health`).
- `src/store/`: Estado modular por dominio con Zustand.
- `src/components/`: UI modular (< 300 líneas por componente), capas Konva 2D y widgets acoplables del HUD.

## Rutas principales

- `/` — Portal de estado y navegación de Duckgeon Master 2.
- `/vtt` — Mesa táctica Canvas 2D (Hex / Cuadrada) con 11 widgets acoplables y presets.
- `/characters` — Fichas reactivas y creador paso a paso.
- `/story` — Línea temporal de campaña, misiones, PNJs con identidad oculta y diálogos ramificados.
- `/memorial` — Salón de los Caídos y gestión de permamuerte.
- `/workshop` — Taller Homebrew tipado con validación Zod e importación/exportación JSON.

## Scripts (Windows PowerShell 5.1)

Usa `npm.cmd` si PowerShell bloquea `npm.ps1`:

```powershell
npm.cmd install
npm.cmd run dev
npm.cmd run typecheck
npm.cmd run test
npm.cmd run lint
npm.cmd run build
```

## Appwrite 2.0 (Setup y Seed SRD)

1. Copia `.env.example` a `.env.local` y configura tus credenciales de Appwrite 2.0.
2. Crea las 27 tablas, columnas e índices:
   ```powershell
   npm.cmd run appwrite:setup
   ```
3. Valida y siembra los 8 archivos SRD 5.1 ES (`src/data/srd/`):
   ```powershell
   node scripts/seed-appwrite-srd.mjs --dry-run
   npm.cmd run appwrite:seed
   ```

> **Seguridad:** Si reutilizaste temporalmente la API key de `jkDnD/.env.local`, **rótala** desde la consola de Appwrite antes de desplegar a producción.

## Despliegue en Dokploy

El repositorio usa la raíz de `duckgeon-master-v2` (con `Dockerfile` en la raíz) y `output: "standalone"` en Next.js para generar una imagen mínima de producción.

1. **Ramas / entornos:** `dev`, `qa` y `prod`. Crea una aplicación en Dokploy por entorno apuntando a la rama correspondiente.
2. **Build Type:** `Dockerfile`
   - `Dockerfile Path`: `Dockerfile`
   - `Docker Context Path`: `.`
   - **Puerto del contenedor:** `3000`
   - **Healthcheck:** `/api/health` (respuesta dinámica en runtime)
3. **Build-time Arguments** (solo variables públicas):
   - `NEXT_PUBLIC_APPWRITE_ENDPOINT`
   - `NEXT_PUBLIC_APPWRITE_PROJECT_ID`
   - `NEXT_PUBLIC_APPWRITE_DATABASE_ID=duckgeon_v2_db`
4. **Environment Variables (Runtime):**
   - Las mismas 3 variables `NEXT_PUBLIC_*`
   - `APPWRITE_API_KEY` (**únicamente en runtime**, nunca en Build Arguments)
5. **Consola de Appwrite:** Registra el dominio de cada entorno (`dev`, `qa`, `prod`) en **Platforms → Web** para habilitar Auth y Realtime CORS, y rota la API key de desarrollo antes de desplegar `prod`.

Para probar el contenedor localmente con Docker Compose:

```powershell
docker compose up --build -d
```
