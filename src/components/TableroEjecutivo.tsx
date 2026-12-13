import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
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
import { useAnimatedNumber } from '../hooks/useAnimatedNumber';
import { CARGO_LABELS, formatClp } from './formatters';
import { RadarChartSVG, type RadarEjeDatum } from './RadarChartSVG';
import {
  DistribucionNivelesN0N3,
  GaugeCumplimientoSIE,
  IlustracionComunidadEscolar,
  IlustracionEscuelaEquilibrio,
} from './ui/IlustracionesEducativas';

type DestinoTablero = 'pme_relojes' | 'perfilador' | 'auditoria_ia' | 'cierre_anual';

interface TableroEjecutivoProps {
  contexto: ContextoEvaluacionInstitucional;
  evaluacion: ResultadoEvaluacionInstitucional;
  onExportarPdf: () => void;
  onAbrirNorma?: (referencia: string) => void;
  onNavegarVista?: (vista: DestinoTablero) => void;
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
  onNavegarVista,
}: TableroEjecutivoProps) {
  const [cargoFiltro, setCargoFiltro] = useState<'TODOS' | CargoResponsable>('TODOS');

  // Cifras animadas con tabular-nums (respetan prefers-reduced-motion)
  const concrecionAnim = useAnimatedNumber(evaluacion.indice_concrecion_real_pct);
  const utmMaxAnim = useAnimatedNumber(evaluacion.exposicion_sie_utm_max);
  const cumplimientoAnim = useAnimatedNumber(evaluacion.cumplimiento_normativo_pct);
  const ejecucionFinAnim = useAnimatedNumber(evaluacion.ejecucion_financiera_global_pct);

  const conteosEvidencia = useMemo(() => {
    const c: Record<0 | 1 | 2 | 3, number> = { 0: 0, 1: 0, 2: 0, 3: 0 };
    for (const acc of contexto.acciones_pme) {
      c[acc.evidencia_nivel_maximo] += 1;
    }
    return c;
  }, [contexto.acciones_pme]);

  const alertaMasUrgente = evaluacion.alertas[0] ?? null;

  const conteosPorCargo = useMemo(() => {
    const map: Record<string, number> = { TODOS: evaluacion.alertas.length };
    for (const a of evaluacion.alertas) {
      map[a.cargo_responsable] = (map[a.cargo_responsable] ?? 0) + 1;
    }
    return map;
  }, [evaluacion.alertas]);

  const alertasFiltradas =
    cargoFiltro === 'TODOS'
      ? evaluacion.alertas
      : evaluacion.alertas.filter((a) => a.cargo_responsable === cargoFiltro);

  const semaforoStyles = {
    VERDE: 'radar-badge-ok',
    AMBAR: 'radar-badge-warn',
    ROJO: 'radar-badge-critical',
  }[evaluacion.semaforo_global];

  const semaforoTexto = {
    VERDE: 'Salud Normativa Óptima',
    AMBAR: 'Atención Preventiva Requerida',
    ROJO: 'Riesgo Crítico de Fiscalización SIE',
  }[evaluacion.semaforo_global];

  const scrollAAlertas = () => {
    const el = document.getElementById('alertas-normativas-tablero');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-6">
      {/* Banner Contextual Editorial + Identidad del Establecimiento */}
      <div className="radar-card radar-stagger flex flex-col gap-4 rounded-2xl border p-5 sm:p-6 transition-colors duration-200 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-4">
          <div className="hidden shrink-0 sm:block">
            <IlustracionComunidadEscolar className="h-20 w-28" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="radar-badge radar-badge-accent rounded-md px-2 py-0.5 font-mono text-xs"
                title="Rol Base de Datos MINEDUC"
              >
                RBD {contexto.perfil.rbd}-{contexto.perfil.dv_rbd}
              </span>
              <span className="text-xs text-[var(--text-secondary)]">
                {contexto.perfil.comuna}, {contexto.perfil.region}
              </span>
              <span className="text-xs text-[var(--text-muted)]">•</span>
              <span className="text-xs text-[var(--text-secondary)]">
                Matrícula:{' '}
                <strong className="tabular-nums text-[var(--text-primary)]">
                  {contexto.perfil.matricula_actual}
                </strong>
              </span>
              {contexto.perfil.ive_sinae_pct !== null && (
                <>
                  <span className="text-xs text-[var(--text-muted)]">•</span>
                  <span className="text-xs text-[var(--text-secondary)]">
                    IVE-SINAE:{' '}
                    <strong className="tabular-nums text-[var(--text-primary)]">
                      {contexto.perfil.ive_sinae_pct}%
                    </strong>
                  </span>
                </>
              )}
            </div>
            <h1 className="radar-h1 mt-1.5">{contexto.perfil.nombre}</h1>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Sostenedor: {contexto.perfil.nombre_sostenedor} (RUT {contexto.perfil.rut_sostenedor})
            </p>
            {alertaMasUrgente && (
              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
                <span className="radar-badge radar-badge-warn px-2 py-0.5 text-[10px]">
                  <AlertTriangle className="h-3 w-3" />
                  Prioridad inmediata
                </span>
                <span className="text-[var(--text-secondary)]">{alertaMasUrgente.titulo}</span>
                {alertaMasUrgente.norma_codigo && onAbrirNorma && (
                  <button
                    type="button"
                    onClick={() => onAbrirNorma(alertaMasUrgente.norma_codigo!)}
                    className="inline-flex items-center gap-1 font-semibold text-[var(--accent-text)] underline-offset-2 hover:underline print:hidden"
                  >
                    Revisar ficha →
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-center">
          <div className={`radar-badge px-3 py-1.5 text-xs ${semaforoStyles}`}>
            {evaluacion.semaforo_global === 'VERDE' ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            )}
            {semaforoTexto}
          </div>
          <button
            type="button"
            onClick={onExportarPdf}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition duration-150 hover:border-[var(--accent-primary)] hover:text-[var(--accent-text)] active:scale-[0.99] print:hidden"
          >
            <Printer className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            Exportar Informe (PDF)
          </button>
        </div>
      </div>

      {/* 4 KPIs Principales Bento (Animados + Clicables) */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavegarVista?.('pme_relojes')}
          style={{ ['--stagger-delay' as string]: '40ms' }}
          className="radar-card radar-card-actionable radar-stagger group flex flex-col justify-between rounded-2xl border p-5 sm:p-6 text-left"
        >
          <div className="flex w-full items-center justify-between gap-2">
            <span className="radar-meta-label" title="Plan de Mejoramiento Educativo ponderado por evidencia">
              Concreción Real PME
            </span>
            <Gauge className="h-4 w-4 shrink-0 text-[var(--accent-teal)]" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="radar-kpi-value text-3xl font-bold text-[var(--text-primary)]">
              {concrecionAnim}%
            </span>
            <span className="tabular-nums text-xs font-medium text-[var(--text-secondary)]">
              vs {evaluacion.avance_pedagogico_bruto_pct}% decl.
            </span>
          </div>
          <div className="mt-3 flex w-full items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Ponderado N0–N3</span>
            <span className="inline-flex items-center gap-0.5 font-semibold text-[var(--accent-teal)] opacity-85 group-hover:opacity-100">
              Ver PME <ArrowUpRight className="h-3.5 w-3.5" />
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={scrollAAlertas}
          style={{
            borderColor: 'var(--status-critical-border)',
            ['--stagger-delay' as string]: '80ms',
          }}
          className="radar-card radar-card-actionable radar-stagger group flex flex-col justify-between rounded-2xl border p-5 sm:p-6 text-left"
        >
          <div className="flex w-full items-center justify-between gap-2">
            <span
              className="radar-meta-label"
              style={{ color: 'var(--status-critical)' }}
              title="Exposición máxima en Unidades Tributarias Mensuales ante la Superintendencia de Educación"
            >
              Exposición Máxima SIE
            </span>
            <Coins className="h-4 w-4 shrink-0" style={{ color: 'var(--status-critical)' }} />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span
              className="radar-kpi-value font-mono text-2xl font-bold"
              style={{ color: 'var(--status-critical)' }}
            >
              {utmMaxAnim.toLocaleString('es-CL')} UTM
            </span>
          </div>
          <div className="mt-2 w-full">
            <p className="font-mono text-xs font-semibold text-[var(--text-primary)]">
              {formatClp(evaluacion.exposicion_sie_clp_max)} máx.
            </p>
            <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
              <span className="tabular-nums">
                Mín: {evaluacion.exposicion_sie_utm_min.toLocaleString('es-CL')} UTM
              </span>
              <span className="inline-flex items-center gap-0.5 font-semibold" style={{ color: 'var(--status-critical)' }}>
                Ver alertas <ArrowUpRight className="h-3.5 w-3.5" />
              </span>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavegarVista?.('perfilador')}
          style={{ ['--stagger-delay' as string]: '120ms' }}
          className="radar-card radar-card-actionable radar-stagger group flex flex-col justify-between rounded-2xl border p-5 sm:p-6 text-left"
        >
          <div className="flex w-full items-center justify-between gap-2">
            <span className="radar-meta-label" title="Superintendencia de Educación — Matriz Normativa">
              Cumplimiento SIE
            </span>
            <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: 'var(--status-ok)' }} />
          </div>
          <div className="mt-2">
            <GaugeCumplimientoSIE
              porcentaje={cumplimientoAnim}
              cumplidas={evaluacion.obligaciones_cumplidas_count}
              aplicables={evaluacion.obligaciones_aplicables_count}
            />
          </div>
          <div className="mt-2 flex w-full items-center justify-end text-xs">
            <span className="inline-flex items-center gap-0.5 font-semibold text-[var(--accent-text)] opacity-85 group-hover:opacity-100">
              Ir a Matriz SIE <ArrowUpRight className="h-3.5 w-3.5" />
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavegarVista?.('cierre_anual')}
          style={{ ['--stagger-delay' as string]: '160ms' }}
          className="radar-card radar-card-actionable radar-stagger group flex flex-col justify-between rounded-2xl border p-5 sm:p-6 text-left"
        >
          <div className="flex w-full items-center justify-between gap-2">
            <span className="radar-meta-label">Ejecución Financiera PME</span>
            <TrendingUp className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-warm)' }} />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="radar-kpi-value text-3xl font-bold text-[var(--text-primary)]">
              {ejecucionFinAnim}%
            </span>
            <span className="tabular-nums text-xs font-medium text-[var(--text-secondary)]">
              Mes {evaluacion.mes_escolar} / 12
            </span>
          </div>
          <div className="mt-3 flex w-full items-center justify-between text-xs text-[var(--text-secondary)]">
            <span className="tabular-nums">{evaluacion.alertas.length} alerta(s) activas</span>
            <span className="inline-flex items-center gap-0.5 font-semibold" style={{ color: 'var(--accent-warm)' }}>
              Cierre anual <ArrowUpRight className="h-3.5 w-3.5" />
            </span>
          </div>
        </button>
      </div>

      {/* Distribución interactiva de niveles de evidencia N0–N3 */}
      <div className="radar-card radar-stagger rounded-2xl border p-5 sm:p-6" style={{ ['--stagger-delay' as string]: '190ms' }}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="radar-h2">Calidad de Evidencias PME (Niveles N0 a N3)</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Pasa el cursor o enfoca cada nivel para revisar su factor de ponderación pedagógica
            </p>
          </div>
          <span className="radar-badge radar-badge-teal px-2.5 py-1 text-[11px]">
            {contexto.acciones_pme.length} acciones evaluadas
          </span>
        </div>
        <DistribucionNivelesN0N3 conteos={conteosEvidencia} />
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
      <div
        id="alertas-normativas-tablero"
        className="radar-card rounded-2xl border p-5 sm:p-6 transition-colors duration-200"
      >
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5" style={{ color: 'var(--status-critical)' }} />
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
              const cnt = conteosPorCargo[cargo] ?? 0;
              return (
                <button
                  key={cargo}
                  type="button"
                  onClick={() => setCargoFiltro(cargo)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${
                    activo
                      ? 'bg-[var(--accent-primary)] text-[var(--accent-on)]'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span>{cargo === 'TODOS' ? 'Todos' : CARGO_LABELS[cargo]}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] tabular-nums ${
                      activo ? 'bg-white/20 text-current' : 'bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {cnt}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {alertasFiltradas.length === 0 ? (
          <div className="radar-surface-2 flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--status-ok-border)] px-6 py-8 text-center">
            <IlustracionEscuelaEquilibrio className="h-16 w-16" />
            <h4 className="mt-2.5 text-sm font-semibold text-[var(--text-primary)]">
              Sin brechas críticas activas
            </h4>
            <p className="mt-1 max-w-md text-xs text-[var(--text-secondary)]">
              No se detectan alertas normativas pendientes para el cargo seleccionado. El establecimiento mantiene equilibrio en este frente.
            </p>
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
