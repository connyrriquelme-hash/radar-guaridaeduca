import { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpDown,
  BookOpen,
  Building2,
  CheckCircle2,
  Coins,
  Download,
  Gauge,
  Lock,
  Search,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import type {
  EstablecimientoRedSnapshot,
  NivelRiesgoRed,
  ResumenSostenedor,
} from '../shared/contracts/radar-v2-contracts';
import { exportarRankingRedCsv } from '../shared/utils/exportar-pme-csv';
import { DEPENDENCIA_LABELS, SEVERIDAD_SIE_STYLES, formatClp } from './formatters';
import { RadarEmptyState, RadarSkeleton } from './ui/EstadosVisuales';

interface ConsolaSostenedorProps {
  resumen: ResumenSostenedor | null;
  cargando: boolean;
  sesionDirectorEstablecimiento?: { rbd: number; nombre: string } | null;
  onSeleccionarEstablecimiento: (estab: EstablecimientoRedSnapshot) => void;
  onAbrirNorma: (codigoNorma: string) => void;
  onNotificar?: (mensaje: string, tipo?: 'success' | 'info') => void;
}

type FiltroVistaRed = 'TODOS' | 'SOLO_D1' | 'CRITICO';
type OrdenColumna = 'exposicion_utm' | 'concrecion_real' | 'cumplimiento_normativo';

const RIESGO_STYLES: Record<NivelRiesgoRed, { label: string; badge: string; fill: string }> = {
  CRITICO: {
    label: 'Crítico',
    badge: 'radar-badge-critical',
    fill: 'var(--status-critical)',
  },
  ALTO: {
    label: 'Alto',
    badge: 'radar-badge-warn',
    fill: 'var(--status-warn)',
  },
  MODERADO: {
    label: 'Moderado',
    badge: 'radar-badge-accent',
    fill: 'var(--accent-primary)',
  },
  BAJO: {
    label: 'Bajo',
    badge: 'radar-badge-ok',
    fill: 'var(--status-ok)',
  },
};

function MatrizRiesgoRedSVG({
  establecimientos,
  onSelect,
}: {
  establecimientos: EstablecimientoRedSnapshot[];
  onSelect: (e: EstablecimientoRedSnapshot) => void;
}) {
  const [hoverId, setHoverId] = useState<string | null>(null);

  const width = 560;
  const height = 288;
  const padL = 56;
  const padR = 28;
  const padT = 36;
  const padB = 38;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const maxRawUtm = Math.max(...establecimientos.map((e) => e.exposicion_utm), 1000);
  const maxUtm = Math.max(1500, Math.ceil((maxRawUtm * 1.15) / 500) * 500);

  const toX = (concrecionPct: number) =>
    padL + (Math.max(0, Math.min(100, concrecionPct)) / 100) * innerW;
  const toY = (utm: number) =>
    padT + innerH - (Math.max(0, Math.min(maxUtm, utm)) / maxUtm) * innerH;

  const midX = toX(65);
  const midY = toY(maxUtm * 0.45);
  const hovered = establecimientos.find((e) => e.id === hoverId) ?? null;

  return (
    <div className="flex flex-col">
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full min-w-[420px] select-none"
          role="img"
          aria-label="Matriz visual de riesgo de red: Concreción Real PME versus Exposición SIE en UTM"
        >
          {/* Cuadrante superior izquierdo: Prioridad de Intervención */}
          <rect
            x={padL}
            y={padT}
            width={midX - padL}
            height={midY - padT}
            fill="var(--status-critical-bg)"
            fillOpacity={0.55}
          />
          <text
            x={padL + 8}
            y={padT + 14}
            fill="var(--status-critical)"
            className="text-[10px] font-semibold"
          >
            Prioridad de Intervención
          </text>

          {/* Cuadrante inferior derecho: Referente de Red */}
          <rect
            x={midX}
            y={midY}
            width={padL + innerW - midX}
            height={padT + innerH - midY}
            fill="var(--status-ok-bg)"
            fillOpacity={0.55}
          />
          <text
            x={padL + innerW - 8}
            y={padT + innerH - 8}
            textAnchor="end"
            fill="var(--status-ok)"
            className="text-[10px] font-semibold"
          >
            Referente de Red
          </text>

          {/* Líneas de cuadrante */}
          <line
            x1={midX}
            y1={padT}
            x2={midX}
            y2={padT + innerH}
            stroke="var(--border-strong)"
            strokeDasharray="4 4"
            strokeWidth={1}
          />
          <line
            x1={padL}
            y1={midY}
            x2={padL + innerW}
            y2={midY}
            stroke="var(--border-strong)"
            strokeDasharray="4 4"
            strokeWidth={1}
          />

          {/* Marco de ejes */}
          <rect
            x={padL}
            y={padT}
            width={innerW}
            height={innerH}
            fill="none"
            stroke="var(--border-subtle)"
            strokeWidth={1.2}
          />

          {/* Ticks Eje X (0%, 25%, 50%, 75%, 100%) */}
          {[0, 25, 50, 75, 100].map((v) => (
            <g key={`x-${v}`}>
              <text
                x={toX(v)}
                y={padT + innerH + 14}
                textAnchor="middle"
                className="fill-[var(--text-secondary)] font-mono text-[10px]"
              >
                {v}%
              </text>
            </g>
          ))}
          <text
            x={padL + innerW / 2}
            y={height - 6}
            textAnchor="middle"
            className="fill-[var(--text-secondary)] text-[10px] font-semibold"
          >
            Concreción Real PME (%) →
          </text>

          {/* Ticks Eje Y (0, 50%, 100% UTM) */}
          {[0, Math.round(maxUtm / 2), maxUtm].map((u) => (
            <text
              key={`y-${u}`}
              x={padL - 8}
              y={toY(u) + 3}
              textAnchor="end"
              className="fill-[var(--text-secondary)] font-mono text-[10px]"
            >
              {u}
            </text>
          ))}
          <text
            x={14}
            y={padT + innerH / 2}
            textAnchor="middle"
            transform={`rotate(-90 14 ${padT + innerH / 2})`}
            className="fill-[var(--text-secondary)] text-[10px] font-semibold"
          >
            Exposición SIE (UTM)
          </text>

          {/* Nodos de establecimientos */}
          {establecimientos.map((estab) => {
            const cx = toX(estab.concrecion_real);
            const cy = toY(estab.exposicion_utm);
            const isHover = hoverId === estab.id;
            const r = Math.min(13, Math.max(7, 6 + Math.round(estab.matricula / 250)));
            const fill = RIESGO_STYLES[estab.nivel_riesgo].fill;

            return (
              <g
                key={estab.id}
                tabIndex={0}
                role="button"
                aria-label={`${estab.nombre}, RBD ${estab.rbd}, Concreción Real ${estab.concrecion_real}%, Exposición ${estab.exposicion_utm} UTM`}
                onMouseEnter={() => setHoverId(estab.id)}
                onMouseLeave={() => setHoverId(null)}
                onFocus={() => setHoverId(estab.id)}
                onBlur={() => setHoverId(null)}
                onClick={() => onSelect(estab)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect(estab);
                  }
                }}
                className="cursor-pointer outline-none"
              >
                <circle
                  cx={cx}
                  cy={cy}
                  r={isHover ? r + 3 : r}
                  fill={fill}
                  fillOpacity={0.88}
                  stroke="var(--bg-surface)"
                  strokeWidth={2}
                  className="transition-all duration-200"
                />
                <text
                  x={cx}
                  y={cy - r - 4}
                  textAnchor="middle"
                  className="fill-[var(--text-primary)] font-mono text-[9.5px] font-semibold"
                >
                  RBD {estab.rbd}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Tooltip / Tarjeta flotante de lectura de nodo */}
      <div
        className={`mt-2.5 min-h-[44px] rounded-xl border px-3.5 py-2.5 text-xs transition-all duration-150 ${
          hovered ? 'radar-card-elevated' : 'radar-surface-2 border-[var(--border-subtle)]'
        }`}
      >
        {hovered ? (
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className={`radar-badge px-2 py-0.5 text-[10px] ${RIESGO_STYLES[hovered.nivel_riesgo].badge}`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                {RIESGO_STYLES[hovered.nivel_riesgo].label}
              </span>
              <strong className="truncate text-[var(--text-primary)]">{hovered.nombre}</strong>
              <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                RBD {hovered.rbd} · {hovered.comuna}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums">
              <span className="font-semibold text-[var(--accent-text)]">
                Real {hovered.concrecion_real}%
              </span>
              <span className="font-semibold" style={{ color: 'var(--status-ok)' }}>
                SIE {hovered.cumplimiento_normativo}%
              </span>
              <span className="font-semibold" style={{ color: 'var(--status-critical)' }}>
                {hovered.exposicion_utm.toLocaleString('es-CL')} UTM
              </span>
            </div>
          </div>
        ) : (
          <span className="text-[var(--text-secondary)]">
            Pasa el cursor o enfoca un establecimiento para ver métricas clave, o haz clic en el nodo para abrir su Tablero Ejecutivo
          </span>
        )}
      </div>
    </div>
  );
}

export function ConsolaSostenedor({
  resumen,
  cargando,
  sesionDirectorEstablecimiento,
  onSeleccionarEstablecimiento,
  onAbrirNorma,
  onNotificar,
}: ConsolaSostenedorProps) {
  const [filtroVista, setFiltroVista] = useState<FiltroVistaRed>('TODOS');
  const [busqueda, setBusqueda] = useState('');
  const [ordenPor, setOrdenPor] = useState<OrdenColumna>('exposicion_utm');

  const tieneRealesD1 = useMemo(
    () => (resumen?.establecimientos.some((e) => e.origen === 'd1') ?? false),
    [resumen]
  );

  const establecimientosFiltrados = useMemo(() => {
    if (!resumen) return [];
    const q = busqueda.trim().toLowerCase();

    return [...resumen.establecimientos]
      .filter((e) => {
        if (filtroVista === 'SOLO_D1' && e.origen !== 'd1') return false;
        if (filtroVista === 'CRITICO' && e.nivel_riesgo !== 'CRITICO') return false;
        if (!q) return true;
        return (
          e.nombre.toLowerCase().includes(q) ||
          String(e.rbd).includes(q) ||
          e.comuna.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (ordenPor === 'exposicion_utm') {
          return b.exposicion_utm - a.exposicion_utm || a.concrecion_real - b.concrecion_real;
        }
        if (ordenPor === 'concrecion_real') {
          return a.concrecion_real - b.concrecion_real || b.exposicion_utm - a.exposicion_utm;
        }
        return (
          a.cumplimiento_normativo - b.cumplimiento_normativo ||
          b.exposicion_utm - a.exposicion_utm
        );
      });
  }, [resumen, filtroVista, busqueda, ordenPor]);

  if (cargando && !resumen) {
    return (
      <RadarSkeleton
        variant="kpi-grid"
        label="Consolidando indicadores de la red institucional..."
      />
    );
  }

  if (!resumen) {
    return (
      <RadarEmptyState
        icono={<Building2 className="h-5 w-5" />}
        titulo="Resumen de red no disponible"
        descripcion="No se pudo consolidar el estado de la red institucional en este momento. Intenta recargar o seleccionar otro mes escolar."
      />
    );
  }

  const badgeModo = {
    d1: {
      texto: 'Red D1 Activa',
      clase:
        'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300',
    },
    mixto: {
      texto: 'Red Mixta D1 + Demo',
      clase:
        'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]',
    },
    demo: {
      texto: 'Red Demo SLEP',
      clase:
        'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300',
    },
  }[resumen.modo_datos];

  const brechaRedPts =
    resumen.resumen_red.concrecion_real_promedio - resumen.resumen_red.avance_declarado_promedio;

  return (
    <div className="space-y-6">
      {sesionDirectorEstablecimiento && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-500/35 dark:bg-amber-500/10 dark:text-amber-200 print:hidden">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
          <div>
            <strong className="font-semibold">Vista acotada por rol Dirección:</strong> tu sesión está vinculada exclusivamente a{' '}
            <strong className="font-semibold">
              {sesionDirectorEstablecimiento.nombre} (RBD {sesionDirectorEstablecimiento.rbd})
            </strong>
            . El resto de la red del sostenedor permanece protegido.
          </div>
        </div>
      )}

      {/* 1. Encabezado Ejecutivo */}
      <div className="radar-card rounded-xl border p-5 transition-colors duration-200">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="radar-h1">
                  Consola de Red — Sostenedor / SLEP
                </h1>
                <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badgeModo.clase}`}>
                  {badgeModo.texto}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                {resumen.resumen_red.total_establecimientos} establecimientos monitoreados · Matrícula
                consolidada:{' '}
                <strong className="text-[var(--text-primary)]">
                  {resumen.resumen_red.matricula_total.toLocaleString('es-CL')}
                </strong>{' '}
                estudiantes · Mes Escolar {resumen.mes_escolar}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
              <input
                type="text"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar por nombre o RBD..."
                className="radar-input w-56 py-1.5 pl-8 pr-3 text-xs placeholder:text-[var(--text-muted)]"
              />
            </div>

            {(
              [
                ['TODOS', 'Todos'],
                ...(tieneRealesD1 ? ([['SOLO_D1', 'Solo D1']] as const) : []),
                ['CRITICO', 'Riesgo Crítico'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFiltroVista(key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  filtroVista === key
                    ? 'bg-[var(--accent)] text-[var(--accent-on)]'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => {
                const archivo = exportarRankingRedCsv(resumen);
                onNotificar?.(
                  `Ranking de red exportado: ${archivo} (${resumen.establecimientos.length} establecimientos)`,
                  'success'
                );
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-2)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition duration-150 hover:border-[var(--accent)] hover:text-[var(--accent-text)] active:scale-[0.99] print:hidden"
            >
              <Download className="h-3.5 w-3.5 text-[var(--accent)]" />
              Exportar Red (.csv)
            </button>
          </div>
        </div>
      </div>

      {/* 2. 4 KPIs Consolidados de la Red */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div
          className="radar-card rounded-xl border p-5 transition-colors duration-200"
          style={{ borderColor: 'var(--status-critical-border)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="radar-meta-label" style={{ color: 'var(--status-critical)' }}>
              Exposición SIE de la Red
            </span>
            <Coins className="h-4 w-4 shrink-0" style={{ color: 'var(--status-critical)' }} />
          </div>
          <div
            className="radar-kpi-value mt-2.5 font-mono text-2xl font-bold"
            style={{ color: 'var(--status-critical)' }}
          >
            {resumen.resumen_red.exposicion_utm_total.toLocaleString('es-CL')} UTM
          </div>
          <p className="mt-1 font-mono text-xs font-semibold text-[var(--text-primary)]">
            {formatClp(resumen.resumen_red.exposicion_clp_total)} techo est.
          </p>
          <p className="mt-1 tabular-nums text-[11px] text-[var(--text-secondary)]">
            {resumen.resumen_red.alertas_criticas_totales} alerta(s) crítica(s) activas en red
          </p>
        </div>

        <div className="radar-card rounded-xl border p-5 transition-colors duration-200">
          <div className="flex items-center justify-between gap-2">
            <span className="radar-meta-label">Concreción Real PME Red</span>
            <Gauge className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
          </div>
          <div className="mt-2.5 flex items-baseline gap-2">
            <span className="radar-kpi-value text-3xl font-bold text-[var(--text-primary)]">
              {resumen.resumen_red.concrecion_real_promedio}%
            </span>
            <span
              className={`radar-badge px-2 py-0.5 font-mono text-[10px] ${
                brechaRedPts < 0 ? 'radar-badge-warn' : 'radar-badge-ok'
              }`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-current" />
              {brechaRedPts > 0 ? `+${brechaRedPts}` : brechaRedPts} pts
            </span>
          </div>
          <p className="mt-1.5 tabular-nums text-xs text-[var(--text-secondary)]">
            Avance declarado promedio: {resumen.resumen_red.avance_declarado_promedio}%
          </p>
        </div>

        <div className="radar-card rounded-xl border p-5 transition-colors duration-200">
          <div className="flex items-center justify-between gap-2">
            <span className="radar-meta-label">Cumplimiento Normativo Red</span>
            <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: 'var(--status-ok)' }} />
          </div>
          <div className="radar-kpi-value mt-2.5 text-3xl font-bold text-[var(--text-primary)]">
            {resumen.resumen_red.cumplimiento_normativo_promedio}%
          </div>
          <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
            Promedio ponderado sobre matriz SIE aplicable a cada colegio
          </p>
        </div>

        <div className="radar-card rounded-xl border p-5 transition-colors duration-200">
          <div className="flex items-center justify-between gap-2">
            <span className="radar-meta-label">Ejecución Financiera Consolidada</span>
            <TrendingUp className="h-4 w-4 shrink-0" style={{ color: 'var(--status-warn)' }} />
          </div>
          <div className="radar-kpi-value mt-2.5 text-3xl font-bold text-[var(--text-primary)]">
            {resumen.resumen_red.ejecucion_financiera_promedio}%
          </div>
          <p className="mt-1.5 font-mono text-[11px] text-[var(--text-secondary)]">
            Sin acción PME: {formatClp(resumen.resumen_red.egresos_sin_pme_total_clp)}
          </p>
        </div>
      </div>

      {/* 3. Matriz Visual de Riesgo SVG + 5. Panel de Brechas Sistémicas */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="radar-card rounded-xl border p-5 xl:col-span-7">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Matriz Visual de Riesgo de Red (Concreción vs. Exposición SIE)
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Identifica establecimientos en cuadrante de intervención prioritaria y referentes de red
              </p>
            </div>
          </div>
          <MatrizRiesgoRedSVG
            establecimientos={establecimientosFiltrados}
            onSelect={onSeleccionarEstablecimiento}
          />
        </div>

        {/* Panel de Brechas Sistémicas */}
        <div className="radar-card rounded-xl border p-5 xl:col-span-5">
          <div className="mb-3 flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-red-600 dark:text-red-400" />
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Brechas Sistémicas de la Red ({resumen.brechas_sistemicas.length})
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Obligaciones recurrentes entre establecimientos · clic para abrir ficha legal
              </p>
            </div>
          </div>

          {resumen.brechas_sistemicas.length === 0 ? (
            <p className="text-xs text-emerald-700 dark:text-emerald-300">
              Sin brechas normativas recurrentes activas en la red.
            </p>
          ) : (
            <div className="max-h-[300px] space-y-2.5 overflow-y-auto pr-1">
              {resumen.brechas_sistemicas.map((b) => {
                const sevStyle = SEVERIDAD_SIE_STYLES[b.severidad];
                return (
                  <div
                    key={b.codigo_norma}
                    className="radar-surface-2 rounded-lg border border-[var(--border-subtle)] p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onAbrirNorma(b.codigo_norma)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--accent-text)] transition hover:opacity-85"
                        title="Ver ficha legal SIE"
                      >
                        <BookOpen className="h-3 w-3" />
                        {b.codigo_norma}
                      </button>
                      <span className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${sevStyle.clase}`}>
                        {b.cantidad_establecimientos} colegio(s) ·{' '}
                        {b.exposicion_utm_acumulada.toLocaleString('es-CL')} UTM
                      </span>
                    </div>
                    <p className="mt-1.5 font-medium text-[var(--text-primary)]">{b.titulo}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 4. Ranking Priorizado de Establecimientos */}
      <div className="radar-card rounded-xl border p-5">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Ranking Priorizado de Establecimientos ({establecimientosFiltrados.length})
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Haz clic en "Abrir Tablero →" para inspeccionar el detalle normativo y PME de cada establecimiento
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <ArrowUpDown className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
            <span className="text-[var(--text-secondary)]">Ordenar:</span>
            {(
              [
                ['exposicion_utm', 'Exposición UTM'],
                ['concrecion_real', 'Concreción Real'],
                ['cumplimiento_normativo', 'Cumplimiento SIE'],
              ] as const
            ).map(([col, label]) => (
              <button
                key={col}
                type="button"
                onClick={() => setOrdenPor(col)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                  ordenPor === col
                    ? 'bg-[var(--accent)] text-[var(--accent-on)]'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {establecimientosFiltrados.length === 0 ? (
          <RadarEmptyState
            icono={<Search className="h-5 w-5" />}
            titulo="Sin establecimientos para los filtros aplicados"
            descripcion="Ningún establecimiento coincide con tu búsqueda o filtro actual. Restablece los filtros para volver a ver toda la red."
            accion={{
              label: 'Limpiar filtros',
              onClick: () => {
                setBusqueda('');
                setFiltroVista('TODOS');
              },
            }}
          />
        ) : (
        <div className="radar-table-wrap">
          <table className="w-full min-w-[860px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                <th className="px-3.5 py-3">Establecimiento / RBD</th>
                <th className="whitespace-nowrap px-3 py-3">Riesgo / Origen</th>
                <th className="whitespace-nowrap px-3 py-3">Concreción Real vs. Declarada</th>
                <th className="whitespace-nowrap px-3 py-3 text-right">Cumpl. SIE</th>
                <th className="whitespace-nowrap px-3 py-3 text-right">Exposición SIE</th>
                <th className="whitespace-nowrap px-3 py-3 text-center">Alertas Crít.</th>
                <th className="whitespace-nowrap px-3.5 py-3 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {establecimientosFiltrados.map((e) => {
                const risk = RIESGO_STYLES[e.nivel_riesgo];
                return (
                  <tr key={e.id} className="align-middle">
                    <td className="px-3.5 py-3.5">
                      <div className="flex items-center gap-2 whitespace-nowrap">
                        <span className="font-mono text-[11px] font-semibold text-[var(--accent-text)]">
                          RBD {e.rbd}
                        </span>
                        <span className="text-[11px] text-[var(--text-secondary)]">
                          {e.comuna} · {e.matricula.toLocaleString('es-CL')} est.
                        </span>
                      </div>
                      <div
                        className="mt-0.5 max-w-[260px] truncate font-semibold text-[var(--text-primary)]"
                        title={e.nombre}
                      >
                        {e.nombre}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)]">
                        {DEPENDENCIA_LABELS[e.dependencia]}
                      </div>
                    </td>

                    <td className="whitespace-nowrap px-3 py-3.5">
                      <div className="flex items-center gap-1.5">
                        <span className={`radar-badge px-2 py-0.5 text-[10px] ${risk.badge}`}>
                          <span className="h-1.5 w-1.5 rounded-full bg-current" />
                          {risk.label}
                        </span>
                        <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-secondary)] uppercase">
                          {e.origen === 'd1' ? 'D1' : 'Demo'}
                        </span>
                      </div>
                    </td>

                    <td className="py-3.5 pr-4">
                      <div className="w-44">
                        <div className="mb-1 flex justify-between font-mono text-[11px]">
                          <span className="font-semibold text-[var(--accent-text)]">
                            Real {e.concrecion_real}%
                          </span>
                          <span className="text-[var(--text-secondary)]">
                            Decl. {e.avance_declarado}%
                          </span>
                        </div>
                        <div className="relative h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-zinc-800">
                          <div
                            className="absolute inset-y-0 left-0 rounded-full bg-emerald-500/35"
                            style={{ width: `${Math.min(100, e.avance_declarado)}%` }}
                          />
                          <div
                            className="absolute inset-y-0 left-0 rounded-full bg-[var(--accent)]"
                            style={{ width: `${Math.min(100, e.concrecion_real)}%` }}
                          />
                        </div>
                      </div>
                    </td>

                    <td className="whitespace-nowrap py-3.5 pr-4 text-right font-mono font-semibold text-[var(--text-primary)]">
                      {e.cumplimiento_normativo}%
                    </td>

                    <td className="whitespace-nowrap py-3.5 pr-4 text-right">
                      <div className="font-mono font-bold text-red-700 dark:text-red-300">
                        {e.exposicion_utm.toLocaleString('es-CL')} UTM
                      </div>
                      <div className="font-mono text-[10px] text-[var(--text-secondary)]">
                        {formatClp(e.exposicion_clp)}
                      </div>
                    </td>

                    <td className="whitespace-nowrap py-3.5 pr-4 text-center">
                      <span
                        className={`inline-block min-w-[28px] rounded-full px-2 py-0.5 font-mono text-xs font-bold ${
                          e.alertas_criticas > 0
                            ? 'bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-300'
                            : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'
                        }`}
                      >
                        {e.alertas_criticas}
                      </span>
                    </td>

                    <td className="whitespace-nowrap py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => onSeleccionarEstablecimiento(e)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-text)] transition hover:opacity-85"
                      >
                        Abrir Tablero
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        )}
      </div>
    </div>
  );
}
