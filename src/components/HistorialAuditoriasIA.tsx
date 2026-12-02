import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  History,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type {
  AuditoriaHistorialItem,
  HistorialAuditoriasResponse,
} from '../shared/contracts/radar-v2-contracts';
import { ensamblarHistorialAuditorias } from '../shared/engine/historial-auditorias';
import { UTM_REFERENCIA_CL_2026 } from '../shared/data/demo-establecimientos';
import { formatClp } from './formatters';
import { RadarEmptyState, RadarSkeleton } from './ui/EstadosVisuales';

interface HistorialAuditoriasIAProps {
  establecimientoId: string;
  refreshKey?: string;
}

type ModoGrafico = 'puntajes' | 'exposicion_utm';

function GraficoEvolucionSVG({
  auditorias,
  modo,
}: {
  auditorias: AuditoriaHistorialItem[];
  modo: ModoGrafico;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 640;
  const height = 256;
  const padL = 58;
  const padR = 36;
  const padT = 30;
  const padB = 42;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const maxUtmRaw = Math.max(
    ...auditorias.map((a) => Math.max(a.exposicion_utm_inicial, a.exposicion_utm_vigente)),
    1000
  );
  const maxUtm = Math.max(1500, Math.ceil((maxUtmRaw * 1.15) / 500) * 500);

  const toX = (idx: number) => {
    if (auditorias.length <= 1) return padL + innerW / 2;
    return padL + (idx / (auditorias.length - 1)) * innerW;
  };

  const toYPct = (pct: number) =>
    padT + innerH - (Math.max(0, Math.min(100, pct)) / 100) * innerH;

  const toYUtm = (utm: number) =>
    padT + innerH - (Math.max(0, Math.min(maxUtm, utm)) / maxUtm) * innerH;

  const buildPath = (valores: number[], mapY: (v: number) => number) =>
    valores
      .map((v, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${mapY(v).toFixed(1)}`)
      .join(' ');

  const hovered = hoverIdx !== null ? auditorias[hoverIdx] : null;

  return (
    <div className="flex flex-col">
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full min-w-[460px] select-none"
          role="img"
          aria-label="Gráfico comparativo de evolución histórica de auditorías IA"
        >
          {/* Grilla horizontal */}
          {(modo === 'puntajes' ? [0, 25, 50, 75, 100] : [0, Math.round(maxUtm / 2), maxUtm]).map(
            (tick) => {
              const y = modo === 'puntajes' ? toYPct(tick) : toYUtm(tick);
              return (
                <g key={`tick-${tick}`}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={padL + innerW}
                    y2={y}
                    stroke="var(--border-subtle)"
                    strokeDasharray="3 3"
                    strokeWidth={1}
                  />
                  <text
                    x={padL - 8}
                    y={y + 3}
                    textAnchor="end"
                    className="fill-[var(--text-secondary)] font-mono text-[10px]"
                  >
                    {modo === 'puntajes' ? `${tick}%` : tick}
                  </text>
                </g>
              );
            }
          )}

          {/* Ejes principales */}
          <line
            x1={padL}
            y1={padT}
            x2={padL}
            y2={padT + innerH}
            stroke="var(--border-strong)"
            strokeWidth={1}
          />
          <line
            x1={padL}
            y1={padT + innerH}
            x2={padL + innerW}
            y2={padT + innerH}
            stroke="var(--border-strong)"
            strokeWidth={1}
          />

          {modo === 'puntajes' ? (
            <>
              {/* Coherencia Global (violeta) */}
              <path
                d={buildPath(
                  auditorias.map((a) => a.coherencia_global),
                  toYPct
                )}
                fill="none"
                stroke="var(--accent)"
                strokeWidth={2.5}
              />
              {/* Cumplimiento Normativo (esmeralda) */}
              <path
                d={buildPath(
                  auditorias.map((a) => a.cumplimiento_normativo),
                  toYPct
                )}
                fill="none"
                stroke="#10b981"
                strokeWidth={2}
                strokeDasharray="5 3"
              />
              {/* Coherencia Inclusiva (sky) */}
              <path
                d={buildPath(
                  auditorias.map((a) => a.coherencia_inclusiva),
                  toYPct
                )}
                fill="none"
                stroke="#38bdf8"
                strokeWidth={1.8}
              />
            </>
          ) : (
            <>
              {/* Exposición Inicial (ámbar punteado) */}
              <path
                d={buildPath(
                  auditorias.map((a) => a.exposicion_utm_inicial),
                  toYUtm
                )}
                fill="none"
                stroke="#f59e0b"
                strokeWidth={2}
                strokeDasharray="5 3"
              />
              {/* Exposición Vigente (rojo sólido) */}
              <path
                d={buildPath(
                  auditorias.map((a) => a.exposicion_utm_vigente),
                  toYUtm
                )}
                fill="none"
                stroke="#ef4444"
                strokeWidth={2.5}
              />
            </>
          )}

          {/* Nodos interactivos y etiquetas X */}
          {auditorias.map((a, i) => {
            const x = toX(i);
            const yMain =
              modo === 'puntajes'
                ? toYPct(a.coherencia_global)
                : toYUtm(a.exposicion_utm_vigente);
            const isHover = hoverIdx === i;

            return (
              <g
                key={a.id}
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
                className="cursor-pointer"
              >
                <circle
                  cx={x}
                  cy={yMain}
                  r={isHover ? 6.5 : 5}
                  fill={modo === 'puntajes' ? 'var(--accent)' : '#ef4444'}
                  stroke="var(--bg-surface)"
                  strokeWidth={2}
                  className="transition-all duration-150"
                />
                <text
                  x={x}
                  y={yMain - 10}
                  textAnchor="middle"
                  className="fill-[var(--text-primary)] font-mono text-[10px] font-bold"
                >
                  {modo === 'puntajes'
                    ? `${a.coherencia_global}%`
                    : `${a.exposicion_utm_vigente} UTM`}
                </text>
                <text
                  x={x}
                  y={padT + innerH + 16}
                  textAnchor="middle"
                  className="fill-[var(--text-primary)] font-mono text-[10px] font-semibold"
                >
                  {a.fecha_iso}
                </text>
                <text
                  x={x}
                  y={padT + innerH + 29}
                  textAnchor="middle"
                  className="fill-[var(--text-secondary)] text-[9.5px]"
                >
                  {a.etiqueta_corte.split('—')[0]?.trim() || `Mes ${a.mes_escolar}`}
                </text>
                <circle cx={x} cy={yMain} r={18} fill="transparent" />
              </g>
            );
          })}
        </svg>
      </div>

      {/* Tooltip activo */}
      <div className="radar-surface-2 mt-2 min-h-[38px] rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs">
        {hovered ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <strong className="text-[var(--text-primary)]">{hovered.etiqueta_corte}</strong>{' '}
              <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                ({hovered.fecha_iso})
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
              <span className="font-semibold text-[var(--accent-text)]">
                Global {hovered.coherencia_global}%
              </span>
              <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                SIE {hovered.cumplimiento_normativo}%
              </span>
              <span className="font-semibold text-red-700 dark:text-red-300">
                Vigente {hovered.exposicion_utm_vigente} UTM
              </span>
              <span className="text-[var(--text-secondary)]">
                Subsanados {hovered.hallazgos_subsanados}/{hovered.hallazgos_totales}
              </span>
            </div>
          </div>
        ) : (
          <span className="text-[var(--text-secondary)]">
            Pasa el cursor sobre cualquier corte histórico para inspeccionar puntajes y mitigación UTM
          </span>
        )}
      </div>
    </div>
  );
}

export function HistorialAuditoriasIA({
  establecimientoId,
  refreshKey,
}: HistorialAuditoriasIAProps) {
  const [historial, setHistorial] = useState<HistorialAuditoriasResponse | null>(null);
  const [cargando, setCargando] = useState(false);
  const [modoGrafico, setModoGrafico] = useState<ModoGrafico>('puntajes');

  useEffect(() => {
    let cancelado = false;
    async function cargar() {
      setCargando(true);
      try {
        const res = await fetch(
          `/api/auditorias/historial?establecimiento_id=${encodeURIComponent(establecimientoId)}`
        );
        if (!res.ok) throw new Error('API historial no disponible');
        const json = (await res.json()) as HistorialAuditoriasResponse;
        if (!cancelado && Array.isArray(json.auditorias)) {
          setHistorial(json);
        }
      } catch {
        if (!cancelado) {
          setHistorial(
            ensamblarHistorialAuditorias({
              establecimientoId,
              auditoriasD1: [],
            })
          );
        }
      } finally {
        if (!cancelado) setCargando(false);
      }
    }
    void cargar();
    return () => {
      cancelado = true;
    };
  }, [establecimientoId, refreshKey]);

  if (cargando && !historial) {
    return (
      <RadarSkeleton
        variant="kpi-grid"
        label="Cargando historial comparativo de auditorías..."
      />
    );
  }

  if (!historial || historial.auditorias.length === 0) {
    return (
      <RadarEmptyState
        icono={<History className="h-5 w-5" />}
        titulo="Sin cortes históricos registrados"
        descripcion="Ejecuta una auditoría documental cruzada (PEI, PME, RICE o Decreto 67) para comenzar a construir la serie histórica de coherencia y mitigación SIE."
      />
    );
  }

  const comp = historial.comparacion_reciente;
  const ultima = historial.auditorias[historial.auditorias.length - 1];

  const badgeModo = {
    d1: {
      texto: 'Historial D1 Real',
      clase:
        'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300',
    },
    mixto: {
      texto: 'Historial Mixto D1 + Demo',
      clase:
        'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]',
    },
    demo: {
      texto: 'Serie Histórica Demo 2026',
      clase:
        'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300',
    },
  }[historial.modo_datos];

  return (
    <div className="space-y-6">
      {/* 1. 4 Tarjetas de Variación (Auditoría anterior vs. actual) */}
      {comp && ultima && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="radar-card rounded-xl border p-5">
            <div className="flex items-center justify-between text-xs font-medium text-[var(--text-secondary)]">
              <span>Variación Coherencia Global</span>
              <TrendingUp className="h-4 w-4 text-[var(--accent)]" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span
                className={`font-mono text-2xl font-bold ${
                  comp.delta_coherencia_global >= 0
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-red-700 dark:text-red-300'
                }`}
              >
                {comp.delta_coherencia_global >= 0
                  ? `+${comp.delta_coherencia_global}`
                  : comp.delta_coherencia_global}{' '}
                pts
              </span>
              <span className="text-xs text-[var(--text-secondary)]">
                (actual: {ultima.coherencia_global}%)
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-[var(--text-secondary)]">
              Corte {comp.fecha_anterior} → {comp.fecha_actual}
            </p>
          </div>

          <div className="radar-card rounded-xl border p-5">
            <div className="flex items-center justify-between text-xs font-medium text-[var(--text-secondary)]">
              <span>Cumplimiento Normativo SIE</span>
              <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span
                className={`font-mono text-2xl font-bold ${
                  comp.delta_cumplimiento_normativo >= 0
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-red-700 dark:text-red-300'
                }`}
              >
                {comp.delta_cumplimiento_normativo >= 0
                  ? `+${comp.delta_cumplimiento_normativo}`
                  : comp.delta_cumplimiento_normativo}{' '}
                pts
              </span>
              <span className="text-xs text-[var(--text-secondary)]">
                (actual: {ultima.cumplimiento_normativo}%)
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-[var(--text-secondary)]">
              Inclusiva:{' '}
              {comp.delta_coherencia_inclusiva >= 0
                ? `+${comp.delta_coherencia_inclusiva}`
                : comp.delta_coherencia_inclusiva}{' '}
              pts
            </p>
          </div>

          <div className="radar-card rounded-xl border border-emerald-200 p-5 dark:border-emerald-500/30">
            <div className="flex items-center justify-between text-xs font-medium text-emerald-800 dark:text-emerald-300">
              <span>Reducción Exposición SIE</span>
              <TrendingDown className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="mt-2 font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-300">
              {comp.delta_exposicion_utm <= 0
                ? `${comp.delta_exposicion_utm} UTM`
                : `+${comp.delta_exposicion_utm} UTM`}
            </div>
            <p className="mt-1 font-mono text-xs font-semibold text-[var(--text-primary)]">
              Mitigado acum.: {formatClp(comp.utm_mitigadas_acumuladas * UTM_REFERENCIA_CL_2026)}
            </p>
          </div>

          <div className="radar-card rounded-xl border p-5">
            <div className="flex items-center justify-between text-xs font-medium text-[var(--text-secondary)]">
              <span>Tasa de Subsanación</span>
              <CheckCircle2 className="h-4 w-4 text-[var(--accent)]" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-bold text-[var(--text-primary)]">
                {comp.tasa_subsanacion_pct}%
              </span>
              <span className="text-xs text-[var(--text-secondary)]">
                ({ultima.hallazgos_subsanados} / {ultima.hallazgos_totales} resueltos)
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-[var(--text-secondary)]">
              Hallazgos críticos vigentes: {ultima.hallazgos_criticos}
            </p>
          </div>
        </div>
      )}

      {/* 2. Gráfico Comparativo de Evolución (SVG puro) */}
      <div className="radar-card rounded-xl border p-5">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-[var(--accent)]" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Evolución Histórica de Auditorías IA
                </h3>
                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badgeModo.clase}`}>
                  {badgeModo.texto}
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Seguimiento longitudinal de coherencia documental y mitigación de multas SIE
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 print:hidden">
            <button
              type="button"
              onClick={() => setModoGrafico('puntajes')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                modoGrafico === 'puntajes'
                  ? 'bg-[var(--accent)] text-[var(--accent-on)]'
                  : 'border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Puntajes de Coherencia (%)
            </button>
            <button
              type="button"
              onClick={() => setModoGrafico('exposicion_utm')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                modoGrafico === 'exposicion_utm'
                  ? 'bg-[var(--accent)] text-[var(--accent-on)]'
                  : 'border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Exposición SIE (UTM)
            </button>
          </div>
        </div>

        {/* Leyenda */}
        <div className="mb-3 flex flex-wrap gap-4 text-[11px] text-[var(--text-secondary)]">
          {modoGrafico === 'puntajes' ? (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent)]" /> Coherencia Global
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Cumplimiento SIE
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-sky-400" /> Coherencia Inclusiva
              </span>
            </>
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Exposición Inicial (UTM)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-red-500" /> Exposición Vigente (UTM)
              </span>
            </>
          )}
        </div>

        <GraficoEvolucionSVG auditorias={historial.auditorias} modo={modoGrafico} />
      </div>

      {/* 3. Tabla Cronológica de Cortes Auditados */}
      <div className="radar-card rounded-xl border p-5">
        <h3 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">
          Cortes Históricos Auditados ({historial.auditorias.length})
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                <th className="py-2.5 pr-4">Fecha / Corte</th>
                <th className="py-2.5 pr-4">Origen / Motor IA</th>
                <th className="py-2.5 pr-4 text-right">Global / SIE / Incl.</th>
                <th className="py-2.5 pr-4 text-right">Exposición Inicial → Vigente</th>
                <th className="py-2.5 pr-4 text-center">Subsanados</th>
                <th className="py-2.5 text-right">Tendencia</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {historial.auditorias.map((a, idx) => {
                const prev = idx > 0 ? historial.auditorias[idx - 1] : null;
                const mejora = prev ? a.coherencia_global - prev.coherencia_global : null;

                return (
                  <tr key={a.id} className="align-middle hover:bg-[var(--bg-surface-2)]/70">
                    <td className="py-3 pr-4">
                      <div className="font-mono text-[11px] font-semibold text-[var(--accent-text)]">
                        {a.fecha_iso}
                      </div>
                      <div className="font-medium text-[var(--text-primary)]">{a.etiqueta_corte}</div>
                    </td>
                    <td className="py-3 pr-4">
                      <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-[var(--text-secondary)]">
                        {a.origen === 'd1' ? 'D1' : 'Demo'}
                      </span>
                      <div className="mt-1 font-mono text-[10px] text-[var(--text-secondary)]">
                        {a.proveedor_ia}
                      </div>
                    </td>
                    <td className="whitespace-nowrap py-3 pr-4 text-right font-mono">
                      <span className="font-bold text-[var(--text-primary)]">
                        {a.coherencia_global}%
                      </span>{' '}
                      <span className="text-[var(--text-muted)]">/</span>{' '}
                      <span className="text-emerald-700 dark:text-emerald-300">
                        {a.cumplimiento_normativo}%
                      </span>{' '}
                      <span className="text-[var(--text-muted)]">/</span>{' '}
                      <span className="text-sky-700 dark:text-sky-300">
                        {a.coherencia_inclusiva}%
                      </span>
                    </td>
                    <td className="whitespace-nowrap py-3 pr-4 text-right font-mono">
                      <span className="text-[var(--text-secondary)]">
                        {a.exposicion_utm_inicial}
                      </span>{' '}
                      →{' '}
                      <span className="font-bold text-red-700 dark:text-red-300">
                        {a.exposicion_utm_vigente} UTM
                      </span>
                      <div className="text-[10px] text-[var(--text-secondary)]">
                        {formatClp(a.exposicion_clp_vigente)}
                      </div>
                    </td>
                    <td className="whitespace-nowrap py-3 pr-4 text-center font-mono">
                      <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                        {a.hallazgos_subsanados}
                      </span>
                      <span className="text-[var(--text-secondary)]"> / {a.hallazgos_totales}</span>
                    </td>
                    <td className="whitespace-nowrap py-3 text-right">
                      {mejora === null ? (
                        <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                          Línea Base
                        </span>
                      ) : mejora >= 0 ? (
                        <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300">
                          +{mejora} pts
                        </span>
                      ) : (
                        <span className="rounded border border-red-200 bg-red-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-red-700 dark:border-red-500/35 dark:bg-red-500/15 dark:text-red-300">
                          {mejora} pts
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
