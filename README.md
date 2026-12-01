# Radar GuaridaEduca — Fase 2 (Sistema Operativo Completo)

Plataforma B2G/B2B de gestión escolar, cumplimiento normativo SIE, evaluación de concreción anual PME y **Auditoría Documental Cruzada con Gemini 2.5 Flash** para establecimientos Municipales/SLEP, Particulares Subvencionados, Particulares Pagados y Administración Delegada de Chile.

## Stack Tecnológico
- **Frontend:** Vite + React 19 + TypeScript + Tailwind CSS v4 + Lucide React + `pdfjs-dist` (extracción PDF en cliente por página + SHA-256)
- **Backend API:** Cloudflare Pages Functions + Hono (`functions/api/[[route]].ts`) + Gemini 2.5 Flash Structured Outputs (`functions/services/gemini-auditor.ts`)
- **Base de Datos:** Cloudflare D1 (SQLite) con migraciones incrementales (`migrations/0001..0003`) y `audit_log_inmutable` append-only
- **Privacidad por Diseño (Ley 21.719):** Sanitizador PII (`src/shared/security/pii-scrubber.ts`) en cliente y backend antes de invocar a Gemini + bitácora de protocolos anonimizada.

## 1. Configuración Local y `.dev.vars`

```bash
# 1. Instalar dependencias
npm install

# 2. Configurar API key de Gemini en local (NO subir a Git)
cp .dev.vars.example .dev.vars
# Edita .dev.vars y pega tu GEMINI_API_KEY de Google AI Studio

# 3. Aplicar migraciones D1 locales (incluye catálogo normativo 2026 y tablas Fase 2)
npx wrangler d1 migrations apply DB --local

# 4. Compilar frontend y levantar Pages Functions + D1 + Gemini en local
npm run build
npx wrangler pages dev dist
```

Abre http://127.0.0.1:8788 en tu navegador.

## 2. Despliegue en Producción (Cloudflare Pages + D1 Remoto)

```bash
# 1. Crear la base de datos D1 remota (una sola vez)
npx wrangler d1 create radar-guaridaeduca-db
# Copia el database_id generado dentro de wrangler.toml

# 2. Aplicar las 3 migraciones SQL en producción
npx wrangler d1 migrations apply DB --remote

# 3. Compilar y desplegar a Cloudflare Pages
npm run build
npx wrangler pages deploy dist --project-name radar-guaridaeduca

# 4. Configurar el secreto GEMINI_API_KEY en Cloudflare Pages
npx wrangler pages secret put GEMINI_API_KEY --project-name radar-guaridaeduca
```

> Alternativamente, en el Dashboard de Cloudflare Pages puedes configurar `GEMINI_API_KEY` en **Settings → Environment variables → Production (Encrypt / Secret)** y enlazar el binding D1 `DB` a `radar-guaridaeduca-db`.

## 3. Endpoints API Principales
- `GET /api/health` — Estado de D1, disponibilidad de `GEMINI_API_KEY` y catálogo normativo.
- `GET /api/demo/:dependencia?mes=9` — Modo Demo con 3 colegios realistas (`MUNICIPAL_SLEP`, `PARTICULAR_SUBVENCIONADO`, `PARTICULAR_PAGADO`).
- `POST /api/auditoria/ejecutar` — Sanitiza PII, ejecuta Gemini 2.5 Flash con `responseSchema` estricto, persiste en D1 (`auditorias_coherencia` / `hallazgos_coherencia`) y registra en `audit_log_inmutable`.
- `GET /api/auditorias/:establecimientoId` — Historial de auditorías IA guardadas.
- `PATCH /api/hallazgos/:hallazgoId/estado` — Actualiza `estado_resolucion` (`ABIERTO`, `EN_CONSEJO_ESCOLAR`, `RESUELTO`, `DESCARTADO`).
- `GET /api/establecimientos`, `POST /api/establecimientos`, `GET /api/establecimientos/:id/contexto` — CRUD real de colegios con generación automática de matriz normativa 2026.
- `POST /api/pme/acciones`, `PATCH /api/pme/acciones/:id/avance` — Gestión de acciones PME e hitos de monitoreo.
- `POST /api/protocolos` — Registro anonimizado en `bitacora_protocolos` validado bajo Ley 21.719.
