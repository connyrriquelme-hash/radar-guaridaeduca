import { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Coins,
  Filter,
  Gauge,
  Printer,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import type {
  CargoResponsable,
  ContextoEvaluacionInstitucional,
  ResultadoEvaluacionInstitucional,
} from '../shared/contracts/radar-v2-contracts';
import { CARGO_LABELS, formatClp } from './formatters';
import { RadarChartSVG, type RadarEjeDatum } from './RadarChartSVG';

interface TableroEjecutivoProps {
  contexto: ContextoEvaluacionInstitucional;
  evaluacion: ResultadoEvaluacionInstitucional;
  onExportarPdf: () => void;
  onAbrirNorma?: (referencia: string) => void;
}

const CARGOS_FILTRO: Array<'TODOS' | CargoResponsable> = [
  'TODOS',
  'DIRECCION',
  'UTP',
  'INSPECTORIA',
  'CONVIVENCIA',
  'PIE',
  'FINANZAS',
];

export function TableroEjecutivo({
  contexto,
  evaluacion,
  onExportarPdf,
  onAbrirNorma,
}: TableroEjecutivoProps) {
  const [cargoFiltro, setCargoFiltro] = useState<'TODOS' | CargoResponsable>('TODOS');

  const alertasFiltradas =
    cargoFiltro === 'TODOS'
      ? evaluacion.alertas
      : evaluacion.alertas.filter((a) => a.cargo_responsable === cargoFiltro);

  const semaforoStyles = {
    VERDE:
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/40',
    AMBAR:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/40',
    ROJO:
      'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/40',
  }[evaluacion.semaforo_global];

  const semaforoTexto = {
    VERDE: 'Salud Normativa Óptima',
    AMBAR: 'Atención Preventiva Requerida',
    ROJO: 'Riesgo Crítico de Fiscalización SIE',
  }[evaluacion.semaforo_global];

  return (
    <div className="space-y-6">
      {/* Header de contexto del establecimiento */}
      <div className="radar-card flex flex-col gap-3 rounded-xl border p-5 transition-colors duration-200 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-xs font-semibold text-[var(--accent-text)]">
              RBD {contexto.perfil.rbd}-{contexto.perfil.dv_rbd}
            </span>
            <span className="text-xs text-[var(--text-secondary)]">
              {contexto.perfil.comuna}, {contexto.perfil.region}
            </span>
            <span className="text-xs text-[var(--text-muted)]">•</span>
            <span className="text-xs text-[var(--text-secondary)]">
              Matrícula:{' '}
              <strong className="text-[var(--text-primary)]">
                {contexto.perfil.matricula_actual}
              </strong>
            </span>
            {contexto.perfil.ive_sinae_pct !== null && (
              <>
                <span className="text-xs text-[var(--text-muted)]">•</span>
                <span className="text-xs text-[var(--text-secondary)]">
                  IVE-SINAE:{' '}
                  <strong className="text-[var(--text-primary)]">
                    {contexto.perfil.ive_sinae_pct}%
                  </strong>
                </span>
              </>
            )}
          </div>
          <h2 className="mt-1.5 text-xl font-semibold text-[var(--text-primary)]">
            {contexto.perfil.nombre}
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Sostenedor: {contexto.perfil.nombre_sostenedor} (RUT {contexto.perfil.rut_sostenedor})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-center">
          <div
            className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold ${semaforoStyles}`}
          >
            <span className="h-2 w-2 rounded-full bg-current" />
            {semaforoTexto}
          </div>
          <button
            type="button"
            onClick={onExportarPdf}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-2)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent)]"
          >
            <Printer className="h-3.5 w-3.5 text-[var(--accent)]" />
            Exportar Informe Ejecutivo (PDF)
          </button>
        </div>
      </div>

      {/* 4 KPIs Principales */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="radar-card rounded-xl border p-5 transition-colors duration-200">
          <div className="flex items-center justify-between text-xs font-medium text-[var(--text-secondary)]">
            <span>Índice de Concreción Real</span>
            <Gauge className="h-4 w-4 text-[var(--accent)]" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold tracking-tight text-[var(--text-primary)]">
              {evaluacion.indice_concrecion_real_pct}%
            </span>
            <span className="text-xs text-[var(--text-secondary)]">
              vs {evaluacion.avance_pedagogico_bruto_pct}% declarado
            </span>
          </div>
          <p className="mt-2 text-xs text-[var(--text-secondary)]">
            Ponderado por calidad de evidencia (N3=1.0, N2=0.85, N1=0.55)
          </p>
        </div>

        <div className="radar-card rounded-xl border border-red-200 p-5 transition-colors duration-200 dark:border-red-500/30">
          <div className="flex items-center justify-between text-xs font-medium text-red-700 dark:text-red-300">
            <span>Exposición Máxima SIE</span>
            <Coins className="h-4 w-4 text-red-600 dark:text-red-400" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tracking-tight text-red-700 dark:text-red-300">
              {evaluacion.exposicion_sie_utm_max.toLocaleString('es-CL')} UTM
            </span>
          </div>
          <p className="mt-2 font-mono text-xs font-semibold text-[var(--text-primary)]">
            {formatClp(evaluacion.exposicion_sie_clp_max)} máx.
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
            Mín: {evaluacion.exposicion_sie_utm_min.toLocaleString('es-CL')} UTM (UTM ={' '}
            {formatClp(evaluacion.utm_referencia_clp)})
          </p>
        </div>

        <div className="radar-card rounded-xl border p-5 transition-colors duration-200">
          <div className="flex items-center justify-between text-xs font-medium text-[var(--text-secondary)]">
            <span>Cumplimiento Normativo</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold tracking-tight text-[var(--text-primary)]">
              {evaluacion.cumplimiento_normativo_pct}%
            </span>
            <span className="text-xs text-[var(--text-secondary)]">
              ({evaluacion.obligaciones_cumplidas_count}/{evaluacion.obligaciones_aplicables_count}{' '}
              normas)
            </span>
          </div>
          <p className="mt-2 text-xs text-[var(--text-secondary)]">
            Matriz filtrada dinámicamente según dependencia y programas
          </p>
        </div>

        <div className="radar-card rounded-xl border p-5 transition-colors duration-200">
          <div className="flex items-center justify-between text-xs font-medium text-[var(--text-secondary)]">
            <span>Ejecución Financiera PME</span>
            <TrendingUp className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold tracking-tight text-[var(--text-primary)]">
              {evaluacion.ejecucion_financiera_global_pct}%
            </span>
            <span className="text-xs text-[var(--text-secondary)]">
              Mes {evaluacion.mes_escolar} / 12
            </span>
          </div>
          <p className="mt-2 text-xs text-[var(--text-secondary)]">
            {evaluacion.alertas.length} alerta(s) activa(s) detectadas por el motor
          </p>
        </div>
      </div>

      {/* Barras Comparativas: Ejecución Física vs Financiera vs Concreción Real por Dimensión PME */}
      <div className="radar-card rounded-xl border p-5 transition-colors duration-200">
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Ejecución Física vs. Financiera y Concreción Real por Dimensión PME
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Detecta descalces entre gasto ejecutado y evidencia pedagógica efectiva
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--text-secondary)]">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[var(--accent)]" /> Concreción Real
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Avance Físico Bruto
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" /> Ejecución Financiera
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* Radar SVG 4 Dimensiones PME */}
          <div className="radar-surface-2 flex flex-col justify-start rounded-xl border p-3.5 xl:col-span-4">
            <div className="mb-1.5">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Radar de Concreción PME
              </h4>
              <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                Brecha entre avance declarado y evidencia real ponderada
              </p>
            </div>
            <RadarChartSVG
              resumenDeclaradoPct={evaluacion.avance_pedagogico_bruto_pct}
              resumenRealPct={evaluacion.indice_concrecion_real_pct}
              datos={evaluacion.dimensiones_pme.map((d): RadarEjeDatum => ({
                etiqueta: d.etiqueta,
                etiquetaCorta:
                  d.dimension === 'GESTION_PEDAGOGICA'
                    ? 'Pedagógica'
                    : d.dimension === 'LIDERAZGO'
                      ? 'Liderazgo'
                      : d.dimension === 'CONVIVENCIA_ESCOLAR'
                        ? 'Convivencia'
                        : 'Recursos',
                declaradoPct: d.avance_fisico_pct,
                concrecionRealPct: d.concrecion_real_pct,
              }))}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:col-span-8">
            {evaluacion.dimensiones_pme.map((dim) => (
            <div
              key={dim.dimension}
              className="radar-surface-2 rounded-lg border p-4 transition-colors duration-200"
            >
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-medium text-[var(--text-primary)]">{dim.etiqueta}</h4>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {dim.cantidad_acciones} acción(es) • {formatClp(dim.presupuesto_ejecutado_clp)}{' '}
                    / {formatClp(dim.presupuesto_planificado_clp)}
                  </p>
                </div>
                <span className="rounded bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-xs font-semibold text-[var(--accent-text)]">
                  Real {dim.concrecion_real_pct}%
                </span>
              </div>

              <div className="space-y-2.5">
                <div>
                  <div className="mb-1 flex justify-between text-[11px] text-[var(--text-secondary)]">
                    <span>Concreción Real (Evidencia Ponderada)</span>
                    <span className="font-mono font-medium text-[var(--text-primary)]">
                      {dim.concrecion_real_pct}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
                      style={{ width: `${Math.min(100, dim.concrecion_real_pct)}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1 flex justify-between text-[11px] text-[var(--text-secondary)]">
                    <span>Avance Pedagógico Bruto</span>
                    <span className="font-mono font-medium text-[var(--text-primary)]">
                      {dim.avance_fisico_pct}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                      style={{ width: `${Math.min(100, dim.avance_fisico_pct)}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1 flex justify-between text-[11px] text-[var(--text-secondary)]">
                    <span>Ejecución Financiera</span>
                    <span className="font-mono font-medium text-[var(--text-primary)]">
                      {dim.ejecucion_financiera_pct}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-amber-500 transition-all duration-300"
                      style={{ width: `${Math.min(100, dim.ejecucion_financiera_pct)}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          ))}
          </div>
        </div>
      </div>

      {/* Panel de Alertas Críticas Filtrable por Cargo Responsable */}
      <div className="radar-card rounded-xl border p-5 transition-colors duration-200">
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-red-600 dark:text-red-400" />
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Alertas Automáticas del Motor Normativo ({alertasFiltradas.length})
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Priorizadas por severidad SIE y exposición financiera estimada
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Filter className="mr-1 h-3.5 w-3.5 text-[var(--text-secondary)]" />
            {CARGOS_FILTRO.map((cargo) => {
              const activo = cargoFiltro === cargo;
              return (
                <button
                  key={cargo}
                  type="button"
                  onClick={() => setCargoFiltro(cargo)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    activo
                      ? 'bg-[var(--accent)] text-[var(--accent-on)]'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {cargo === 'TODOS' ? 'Todos los Cargos' : CARGO_LABELS[cargo]}
                </button>
              );
            })}
          </div>
        </div>

        {alertasFiltradas.length === 0 ? (
          <div className="flex items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-200">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            Sin alertas activas para el filtro seleccionado.
          </div>
        ) : (
          <div className="space-y-3">
            {alertasFiltradas.map((alerta) => {
              const sevColor =
                alerta.severidad === 'CRITICA'
                  ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/35 dark:bg-red-500/15 dark:text-red-300'
                  : alerta.severidad === 'ALTA'
                    ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300'
                    : 'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-500/35 dark:bg-sky-500/15 dark:text-sky-300';

              return (
                <div
                  key={alerta.id}
                  className="radar-surface-2 rounded-lg border p-4 transition hover:border-[var(--border-strong)]"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex items-start gap-3">
                      <AlertTriangle
                        className={`mt-0.5 h-4 w-4 shrink-0 ${
                          alerta.severidad === 'CRITICA'
                            ? 'text-red-600 dark:text-red-400'
                            : alerta.severidad === 'ALTA'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-sky-600 dark:text-sky-400'
                        }`}
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${sevColor}`}
                          >
                            {alerta.severidad}
                          </span>
                          <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-primary)]">
                            Responsable: {CARGO_LABELS[alerta.cargo_responsable]}
                          </span>
                          {alerta.norma_codigo && (
                            <button
                              type="button"
                              onClick={() => onAbrirNorma?.(alerta.norma_codigo!)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--accent-text)] transition hover:opacity-85"
                              title="Ver ficha legal SIE"
                            >
                              <BookOpen className="h-3 w-3" />
                              {alerta.norma_codigo}
                            </button>
                          )}
                        </div>
                        <h4 className="mt-1.5 text-sm font-semibold text-[var(--text-primary)]">
                          {alerta.titulo}
                        </h4>
                        <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                          {alerta.descripcion}
                        </p>
                        <p className="mt-2 text-xs text-[var(--text-secondary)]">
                          <span className="font-semibold text-[var(--accent-text)]">
                            Acción sugerida:
                          </span>{' '}
                          {alerta.accion_sugerida}
                        </p>
                      </div>
                    </div>

                    {alerta.utm_max > 0 && (
                      <div className="shrink-0 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-right dark:border-red-500/30 dark:bg-red-500/10">
                        <div className="font-mono text-xs font-bold text-red-700 dark:text-red-300">
                          {alerta.utm_min}–{alerta.utm_max} UTM
                        </div>
                        <div className="font-mono text-[11px] text-red-800/80 dark:text-zinc-300">
                          Hasta {formatClp(alerta.clp_max_estimado)}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
