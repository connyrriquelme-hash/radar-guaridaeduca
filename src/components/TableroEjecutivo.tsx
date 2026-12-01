import { useState } from 'react';
import {
  AlertTriangle,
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

interface TableroEjecutivoProps {
  contexto: ContextoEvaluacionInstitucional;
  evaluacion: ResultadoEvaluacionInstitucional;
  onExportarPdf: () => void;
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

export function TableroEjecutivo({ contexto, evaluacion, onExportarPdf }: TableroEjecutivoProps) {
  const [cargoFiltro, setCargoFiltro] = useState<'TODOS' | CargoResponsable>('TODOS');

  const alertasFiltradas =
    cargoFiltro === 'TODOS'
      ? evaluacion.alertas
      : evaluacion.alertas.filter((a) => a.cargo_responsable === cargoFiltro);

  const semaforoStyles = {
    VERDE: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    AMBAR: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    ROJO: 'bg-red-500/15 text-red-300 border-red-500/40',
  }[evaluacion.semaforo_global];

  const semaforoTexto = {
    VERDE: 'Salud Normativa Óptima',
    AMBAR: 'Atención Preventiva Requerida',
    ROJO: 'Riesgo Crítico de Fiscalización SIE',
  }[evaluacion.semaforo_global];

  return (
    <div className="space-y-6">
      {/* Header de contexto del establecimiento */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#232634] bg-[#14161D] p-5 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-[#b57edc]/15 px-2 py-0.5 font-mono text-xs font-semibold text-[#d3aef0] border border-[#b57edc]/30">
              RBD {contexto.perfil.rbd}-{contexto.perfil.dv_rbd}
            </span>
            <span className="text-xs text-zinc-400">
              {contexto.perfil.comuna}, {contexto.perfil.region}
            </span>
            <span className="text-xs text-zinc-500">•</span>
            <span className="text-xs text-zinc-400">
              Matrícula: <strong className="text-zinc-200">{contexto.perfil.matricula_actual}</strong>
            </span>
            {contexto.perfil.ive_sinae_pct !== null && (
              <>
                <span className="text-xs text-zinc-500">•</span>
                <span className="text-xs text-zinc-400">
                  IVE-SINAE: <strong className="text-zinc-200">{contexto.perfil.ive_sinae_pct}%</strong>
                </span>
              </>
            )}
          </div>
          <h2 className="mt-1.5 text-xl font-semibold text-zinc-100">{contexto.perfil.nombre}</h2>
          <p className="text-xs text-zinc-400">
            Sostenedor: {contexto.perfil.nombre_sostenedor} (RUT {contexto.perfil.rut_sostenedor})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-center">
          <div className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold ${semaforoStyles}`}>
            <span className="h-2 w-2 rounded-full bg-current" />
            {semaforoTexto}
          </div>
          <button
            type="button"
            onClick={onExportarPdf}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2C3042] bg-[#0F1117] px-3 py-2 text-xs font-semibold text-zinc-200 transition hover:border-[#b57edc]/60"
          >
            <Printer className="h-3.5 w-3.5 text-[#b57edc]" />
            Exportar Informe Ejecutivo (PDF)
          </button>
        </div>
      </div>

      {/* 4 KPIs Principales */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-[#232634] bg-[#14161D] p-5">
          <div className="flex items-center justify-between text-xs font-medium text-zinc-400">
            <span>Índice de Concreción Real</span>
            <Gauge className="h-4 w-4 text-[#b57edc]" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold tracking-tight text-zinc-100">
              {evaluacion.indice_concrecion_real_pct}%
            </span>
            <span className="text-xs text-zinc-400">
              vs {evaluacion.avance_pedagogico_bruto_pct}% declarado
            </span>
          </div>
          <p className="mt-2 text-xs text-zinc-500">
            Ponderado por calidad de evidencia (N3=1.0, N2=0.85, N1=0.55)
          </p>
        </div>

        <div className="rounded-xl border border-[#232634] bg-[#14161D] p-5">
          <div className="flex items-center justify-between text-xs font-medium text-zinc-400">
            <span>Exposición Máxima SIE</span>
            <Coins className="h-4 w-4 text-red-400" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tracking-tight text-red-300">
              {evaluacion.exposicion_sie_utm_max.toLocaleString('es-CL')} UTM
            </span>
          </div>
          <p className="mt-2 font-mono text-xs text-zinc-300">
            {formatClp(evaluacion.exposicion_sie_clp_max)} máx.
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-500">
            Mín: {evaluacion.exposicion_sie_utm_min.toLocaleString('es-CL')} UTM (UTM = {formatClp(evaluacion.utm_referencia_clp)})
          </p>
        </div>

        <div className="rounded-xl border border-[#232634] bg-[#14161D] p-5">
          <div className="flex items-center justify-between text-xs font-medium text-zinc-400">
            <span>Cumplimiento Normativo</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold tracking-tight text-zinc-100">
              {evaluacion.cumplimiento_normativo_pct}%
            </span>
            <span className="text-xs text-zinc-400">
              ({evaluacion.obligaciones_cumplidas_count}/{evaluacion.obligaciones_aplicables_count} normas)
            </span>
          </div>
          <p className="mt-2 text-xs text-zinc-500">
            Matriz filtrada dinámicamente según dependencia y programas
          </p>
        </div>

        <div className="rounded-xl border border-[#232634] bg-[#14161D] p-5">
          <div className="flex items-center justify-between text-xs font-medium text-zinc-400">
            <span>Ejecución Financiera PME</span>
            <TrendingUp className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold tracking-tight text-zinc-100">
              {evaluacion.ejecucion_financiera_global_pct}%
            </span>
            <span className="text-xs text-zinc-400">
              Mes {evaluacion.mes_escolar} / 12
            </span>
          </div>
          <p className="mt-2 text-xs text-zinc-500">
            {evaluacion.alertas.length} alerta(s) activa(s) detectadas por el motor
          </p>
        </div>
      </div>

      {/* Barras Comparativas: Ejecución Física vs Financiera vs Concreción Real por Dimensión PME */}
      <div className="rounded-xl border border-[#232634] bg-[#14161D] p-5">
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">
              Ejecución Física vs. Financiera y Concreción Real por Dimensión PME
            </h3>
            <p className="text-xs text-zinc-400">
              Detecta descalces entre gasto ejecutado y evidencia pedagógica efectiva
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-400">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#b57edc]" /> Concreción Real
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400/80" /> Avance Físico Bruto
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-amber-400/80" /> Ejecución Financiera
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {evaluacion.dimensiones_pme.map((dim) => (
            <div
              key={dim.dimension}
              className="rounded-lg border border-[#232634] bg-[#0F1117] p-4"
            >
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-medium text-zinc-100">{dim.etiqueta}</h4>
                  <p className="text-[11px] text-zinc-500">
                    {dim.cantidad_acciones} acción(es) • {formatClp(dim.presupuesto_ejecutado_clp)} /{' '}
                    {formatClp(dim.presupuesto_planificado_clp)}
                  </p>
                </div>
                <span className="rounded bg-[#b57edc]/15 px-2 py-0.5 font-mono text-xs font-semibold text-[#d3aef0]">
                  Real {dim.concrecion_real_pct}%
                </span>
              </div>

              <div className="space-y-2.5">
                <div>
                  <div className="mb-1 flex justify-between text-[11px] text-zinc-400">
                    <span>Concreción Real (Evidencia Ponderada)</span>
                    <span className="font-mono text-zinc-200">{dim.concrecion_real_pct}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-[#b57edc] transition-all duration-300"
                      style={{ width: `${Math.min(100, dim.concrecion_real_pct)}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1 flex justify-between text-[11px] text-zinc-400">
                    <span>Avance Pedagógico Bruto</span>
                    <span className="font-mono text-zinc-200">{dim.avance_fisico_pct}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-emerald-400/80 transition-all duration-300"
                      style={{ width: `${Math.min(100, dim.avance_fisico_pct)}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1 flex justify-between text-[11px] text-zinc-400">
                    <span>Ejecución Financiera</span>
                    <span className="font-mono text-zinc-200">{dim.ejecucion_financiera_pct}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-amber-400/80 transition-all duration-300"
                      style={{ width: `${Math.min(100, dim.ejecucion_financiera_pct)}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Panel de Alertas Críticas Filtrable por Cargo Responsable */}
      <div className="rounded-xl border border-[#232634] bg-[#14161D] p-5">
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-red-400" />
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">
                Alertas Automáticas del Motor Normativo ({alertasFiltradas.length})
              </h3>
              <p className="text-xs text-zinc-400">
                Priorizadas por severidad SIE y exposición financiera estimada
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Filter className="mr-1 h-3.5 w-3.5 text-zinc-500" />
            {CARGOS_FILTRO.map((cargo) => {
              const activo = cargoFiltro === cargo;
              return (
                <button
                  key={cargo}
                  type="button"
                  onClick={() => setCargoFiltro(cargo)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    activo
                      ? 'bg-[#b57edc] text-[#0A0A0C]'
                      : 'border border-[#262938] bg-[#0F1117] text-zinc-300 hover:border-[#b57edc]/50'
                  }`}
                >
                  {cargo === 'TODOS' ? 'Todos los Cargos' : CARGO_LABELS[cargo]}
                </button>
              );
            })}
          </div>
        </div>

        {alertasFiltradas.length === 0 ? (
          <div className="flex items-center gap-3 rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-4 text-sm text-emerald-200">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
            Sin alertas activas para el filtro seleccionado.
          </div>
        ) : (
          <div className="space-y-3">
            {alertasFiltradas.map((alerta) => {
              const sevColor =
                alerta.severidad === 'CRITICA'
                  ? 'border-red-500/35 bg-red-500/10 text-red-300'
                  : alerta.severidad === 'ALTA'
                    ? 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                    : 'border-sky-500/35 bg-sky-500/10 text-sky-300';

              return (
                <div
                  key={alerta.id}
                  className="rounded-lg border border-[#232634] bg-[#0F1117] p-4 transition hover:border-[#34384E]"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex items-start gap-3">
                      <AlertTriangle
                        className={`mt-0.5 h-4 w-4 shrink-0 ${
                          alerta.severidad === 'CRITICA'
                            ? 'text-red-400'
                            : alerta.severidad === 'ALTA'
                              ? 'text-amber-400'
                              : 'text-sky-400'
                        }`}
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`rounded border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${sevColor}`}>
                            {alerta.severidad}
                          </span>
                          <span className="rounded bg-zinc-800 px-2 py-0.5 text-[11px] font-medium text-zinc-300">
                            Responsable: {CARGO_LABELS[alerta.cargo_responsable]}
                          </span>
                          {alerta.norma_codigo && (
                            <span className="font-mono text-[11px] text-[#d3aef0]">
                              {alerta.norma_codigo}
                            </span>
                          )}
                        </div>
                        <h4 className="mt-1.5 text-sm font-semibold text-zinc-100">
                          {alerta.titulo}
                        </h4>
                        <p className="mt-1 text-xs leading-relaxed text-zinc-300">
                          {alerta.descripcion}
                        </p>
                        <p className="mt-2 text-xs text-zinc-400">
                          <span className="font-semibold text-[#d3aef0]">Acción sugerida:</span>{' '}
                          {alerta.accion_sugerida}
                        </p>
                      </div>
                    </div>

                    {alerta.utm_max > 0 && (
                      <div className="shrink-0 rounded-lg border border-red-500/25 bg-red-500/5 px-3 py-2 text-right">
                        <div className="font-mono text-xs font-semibold text-red-300">
                          {alerta.utm_min}–{alerta.utm_max} UTM
                        </div>
                        <div className="font-mono text-[11px] text-zinc-400">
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
