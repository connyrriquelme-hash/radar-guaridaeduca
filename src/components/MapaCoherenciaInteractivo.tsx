import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileCheck2,
  GitBranch,
  Link2Off,
  ShieldAlert,
  X,
} from 'lucide-react';
import type {
  ContextoEvaluacionInstitucional,
  ObligacionNormativa,
  ResultadoEvaluacionInstitucional,
} from '../shared/contracts/radar-v2-contracts';
import { ETIQUETAS_DIMENSION_PME } from '../shared/engine/evaluador-institucional';
import {
  construirMapaCoherencia,
  seleccionarCadenaCoherencia,
  type CadenaCoherencia,
  type EstadoCadenaCoherencia,
  type NivelCoherencia,
  type SeleccionMapaCoherencia,
} from '../utils/mapa-coherencia';
import { RadarEmptyState } from './ui/EstadosVisuales';

interface MapaCoherenciaInteractivoProps {
  contexto: ContextoEvaluacionInstitucional;
  evaluacion: ResultadoEvaluacionInstitucional;
  catalogo: readonly ObligacionNormativa[];
  onAbrirNorma: (codigoNorma: string) => void;
  onIrAccionPme: (accionId: string) => void;
}

type FiltroMapa = 'TODAS' | EstadoCadenaCoherencia;

const NIVEL_STYLES: Record<NivelCoherencia, { label: string; clase: string }> = {
  N3: { label: 'N3 · Impacto', clase: 'radar-badge-ok' },
  N2: { label: 'N2 · Implementación', clase: 'radar-badge-accent' },
  N1: { label: 'N1 · Trámite', clase: 'radar-badge-warn' },
  N0: { label: 'N0 · Sin evidencia', clase: 'radar-badge-critical' },
};

const ESTADO_CADENA_META: Record<
  EstadoCadenaCoherencia,
  { label: string; clase: string; icon: typeof CheckCircle2 }
> = {
  ROTO: {
    label: 'Eslabón roto / crítico',
    clase: 'radar-badge-critical',
    icon: ShieldAlert,
  },
  EN_CONSOLIDACION: {
    label: 'En consolidación',
    clase: 'radar-badge-warn',
    icon: Clock,
  },
  COMPLETO: {
    label: 'Trazabilidad completa',
    clase: 'radar-badge-ok',
    icon: CheckCircle2,
  },
};

function ConectorBezierSVG({
  estado,
  activo,
  invertirCurva = false,
}: {
  estado: EstadoCadenaCoherencia;
  activo: boolean;
  invertirCurva?: boolean;
}) {
  const strokeColor =
    estado === 'COMPLETO'
      ? 'var(--accent-teal)'
      : estado === 'ROTO'
        ? 'var(--status-critical)'
        : 'var(--status-warn)';
  const esDiscontinuo = estado !== 'COMPLETO';
  const pathD = invertirCurva
    ? 'M 3 10 C 16 10, 20 22, 33 22'
    : 'M 3 22 C 16 22, 20 10, 33 10';

  return (
    <svg
      viewBox="0 0 36 32"
      className="h-8 w-9 shrink-0 overflow-visible"
      aria-hidden="true"
      data-conector-svg="true"
      data-conector-activo={activo ? 'true' : 'false'}
      data-conector-estado={estado}
    >
      <path
        d={pathD}
        fill="none"
        stroke={strokeColor}
        strokeWidth={activo ? 2.5 : 1.75}
        strokeLinecap="round"
        strokeDasharray={esDiscontinuo ? '4 3' : undefined}
        className={activo ? 'radar-svg-flow' : 'transition-all duration-200'}
        opacity={activo ? 1 : 0.65}
      />
      <circle
        cx="3"
        cy={invertirCurva ? '10' : '22'}
        r={activo ? 2.6 : 2}
        fill={strokeColor}
        opacity={activo ? 1 : 0.7}
      />
      <circle
        cx="33"
        cy={invertirCurva ? '22' : '10'}
        r={activo ? 2.8 : 2.1}
        fill={strokeColor}
        opacity={activo ? 1 : 0.85}
      />
    </svg>
  );
}

export function MapaCoherenciaInteractivo({
  contexto,
  evaluacion,
  catalogo,
  onAbrirNorma,
  onIrAccionPme,
}: MapaCoherenciaInteractivoProps) {
  const [filtro, setFiltro] = useState<FiltroMapa>('TODAS');
  const [seleccion, setSeleccion] = useState<SeleccionMapaCoherencia | null>(null);
  const [hoverCadenaId, setHoverCadenaId] = useState<string | null>(null);

  const mapa = useMemo(
    () => construirMapaCoherencia(contexto, evaluacion, catalogo),
    [contexto, evaluacion, catalogo]
  );

  const cadenasFiltradas = useMemo(() => {
    if (filtro === 'TODAS') return mapa.cadenas;
    return mapa.cadenas.filter((c) => c.estadoCadena === filtro);
  }, [mapa.cadenas, filtro]);

  const resultadoSeleccion = useMemo(
    () => seleccionarCadenaCoherencia(mapa, seleccion),
    [mapa, seleccion]
  );

  const alternarSeleccion = (tipo: 'NORMA' | 'ACCION', id: string) => {
    setSeleccion((prev) => (prev && prev.tipo === tipo && prev.id === id ? null : { tipo, id }));
  };

  const filtros: Array<{ id: FiltroMapa; label: string; count: number }> = [
    { id: 'TODAS', label: 'Todas', count: mapa.conteos.total },
    { id: 'ROTO', label: 'Eslabones rotos / críticos', count: mapa.conteos.rotos },
    { id: 'EN_CONSOLIDACION', label: 'En consolidación', count: mapa.conteos.enConsolidacion },
    { id: 'COMPLETO', label: 'Trazabilidad completa', count: mapa.conteos.completos },
  ];

  const cadenaActiva: CadenaCoherencia | null = resultadoSeleccion.cadenaPrincipal;

  return (
    <div className="space-y-5">
      {/* Encabezado Ejecutivo del Mapa */}
      <section className="radar-card p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <GitBranch className="h-5 w-5 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
              <h1 className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
                Mapa Interactivo de Coherencia Normativa y PME
              </h1>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
              Trazabilidad visual en vivo entre cada <strong>Norma Legal SIE</strong>, su{' '}
              <strong>Nivel de Concreción (N0–N3)</strong>, las <strong>Acciones PME</strong>{' '}
              vinculadas y el estado de <strong>Respaldo / Verificación</strong> para{' '}
              <span className="font-semibold text-[var(--text-primary)]">
                {contexto.perfil.nombre} (RBD {contexto.perfil.rbd}-{contexto.perfil.dv_rbd})
              </span>
              .
            </p>
          </div>

          {/* Resumen numérico compacto */}
          <div className="grid grid-cols-3 gap-2.5 sm:shrink-0">
            <div className="rounded-xl border border-[var(--status-critical-border)] bg-[var(--status-critical-bg)] px-3 py-2 text-center">
              <div className="text-lg font-bold tabular-nums text-[var(--status-critical)]">
                {mapa.conteos.rotos}
              </div>
              <div className="text-[10.5px] font-semibold text-[var(--status-critical)]">
                Rotos / Críticos
              </div>
            </div>
            <div className="rounded-xl border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] px-3 py-2 text-center">
              <div className="text-lg font-bold tabular-nums text-[var(--status-warn)]">
                {mapa.conteos.enConsolidacion}
              </div>
              <div className="text-[10.5px] font-semibold text-[var(--status-warn)]">
                Consolidación
              </div>
            </div>
            <div className="rounded-xl border border-[var(--status-ok-border)] bg-[var(--status-ok-bg)] px-3 py-2 text-center">
              <div className="text-lg font-bold tabular-nums text-[var(--status-ok)]">
                {mapa.conteos.completos}
              </div>
              <div className="text-[10.5px] font-semibold text-[var(--status-ok)]">
                Completos
              </div>
            </div>
          </div>
        </div>

        {/* Barra de filtros interactivos (oculta en impresión) */}
        <div
          className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-4 print:hidden"
          role="group"
          aria-label="Filtrar mapa de coherencia por estado"
        >
          {filtros.map((f) => {
            const activo = filtro === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={activo}
                onClick={() => {
                  setFiltro(f.id);
                  setSeleccion(null);
                }}
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors duration-150 ${
                  activo
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-on)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span>{f.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                    activo
                      ? 'bg-white/20 text-current'
                      : 'bg-[var(--bg-surface)] text-[var(--text-primary)]'
                  }`}
                >
                  {f.count}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Tarjeta Contextual del Eslabón Seleccionado */}
      {resultadoSeleccion.haySeleccion && cadenaActiva && (
        <section
          aria-label="Diagnóstico del eslabón seleccionado"
          className="radar-card-elevated rounded-2xl border border-[var(--accent-border)] p-4 sm:p-5 print:hidden"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                {(() => {
                  const meta = ESTADO_CADENA_META[cadenaActiva.estadoCadena];
                  const IconEstado = meta.icon;
                  return (
                    <span className={`radar-badge ${meta.clase}`}>
                      <IconEstado className="h-3.5 w-3.5" aria-hidden="true" />
                      {meta.label}
                    </span>
                  );
                })()}
                <span className="font-mono text-xs font-bold text-[var(--accent-text)]">
                  {cadenaActiva.norma.codigo}
                </span>
                <span className="text-xs text-[var(--text-secondary)]">
                  {ETIQUETAS_DIMENSION_PME[cadenaActiva.dimensionPme]}
                </span>
                {cadenaActiva.exposicionUtm > 0 && (
                  <span className="radar-badge radar-badge-critical font-mono tabular-nums">
                    Hasta {cadenaActiva.exposicionUtm.toLocaleString('es-CL')} UTM
                  </span>
                )}
              </div>
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                {cadenaActiva.norma.titulo}
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">{cadenaActiva.diagnostico}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
              <button
                type="button"
                onClick={() => onAbrirNorma(cadenaActiva.norma.codigo)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-on)] transition hover:opacity-90 active:scale-[0.99]"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Abrir ficha legal
              </button>
              {(resultadoSeleccion.accionPrincipal ?? cadenaActiva.accionesVinculadas[0]) && (
                <button
                  type="button"
                  onClick={() => {
                    const target =
                      resultadoSeleccion.accionPrincipal ?? cadenaActiva.accionesVinculadas[0];
                    if (target) onIrAccionPme(target.id);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)] hover:text-[var(--accent-text)]"
                >
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  Ir a acción PME
                </button>
              )}
              <button
                type="button"
                onClick={() => setSeleccion(null)}
                aria-label="Limpiar selección de cadena"
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" />
                Limpiar
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Encabezados de Columnas (solo escritorio) */}
      {cadenasFiltradas.length > 0 && (
        <div className="hidden grid-cols-[1.35fr_36px_0.75fr_36px_1.35fr_36px_1fr] items-center gap-1.5 px-3 lg:grid">
          <div className="radar-meta-label">1. Norma Legal SIE</div>
          <div />
          <div className="radar-meta-label text-center">2. Nivel N0–N3</div>
          <div />
          <div className="radar-meta-label">3. Acción PME Vinculada</div>
          <div />
          <div className="radar-meta-label">4. Respaldo / Verificación</div>
        </div>
      )}

      {/* Cadenas Conectadas */}
      {cadenasFiltradas.length === 0 ? (
        <RadarEmptyState
          titulo="Sin cadenas de coherencia en este filtro"
          descripcion="No hay obligaciones normativas que coincidan con el estado seleccionado para este establecimiento."
          accion={{ label: 'Ver todas las cadenas', onClick: () => setFiltro('TODAS') }}
        />
      ) : (
        <div className="space-y-3">
          {cadenasFiltradas.map((cadena) => {
            const destacada =
              resultadoSeleccion.haySeleccion && resultadoSeleccion.cadenaIds.has(cadena.id);
            const atenuada =
              resultadoSeleccion.haySeleccion && !resultadoSeleccion.cadenaIds.has(cadena.id);
            const estadoMeta = ESTADO_CADENA_META[cadena.estadoCadena];
            const IconEstado = estadoMeta.icon;
            const nivelMeta = NIVEL_STYLES[cadena.nivel];

            const bordeCadena = destacada
              ? 'border-[var(--accent-primary)] ring-2 ring-[var(--accent-soft)]'
              : cadena.estadoCadena === 'ROTO'
                ? 'border-[var(--status-critical-border)]'
                : 'border-[var(--border-subtle)]';

            const conectorActivo = destacada || hoverCadenaId === cadena.id;

            return (
              <article
                key={cadena.id}
                data-cadena-id={cadena.id}
                data-estado-cadena={cadena.estadoCadena}
                data-destacado={destacada ? 'true' : 'false'}
                data-atenuado={atenuada ? 'true' : 'false'}
                onMouseEnter={() => setHoverCadenaId(cadena.id)}
                onMouseLeave={() => setHoverCadenaId((prev) => (prev === cadena.id ? null : prev))}
                className={`radar-card rounded-2xl border p-3.5 transition-all duration-200 sm:p-4 ${bordeCadena} ${
                  atenuada ? 'opacity-40' : 'opacity-100'
                }`}
              >
                <div className="grid grid-cols-1 items-center gap-3 lg:grid-cols-[1.35fr_36px_0.75fr_36px_1.35fr_36px_1fr] lg:gap-1.5">
                  {/* Columna 1: Norma Legal */}
                  <button
                    type="button"
                    onClick={() => alternarSeleccion('NORMA', cadena.id)}
                    aria-pressed={seleccion?.tipo === 'NORMA' && seleccion.id === cadena.id}
                    className={`group flex w-full flex-col rounded-xl border p-3 text-left transition-colors duration-150 ${
                      seleccion?.tipo === 'NORMA' && seleccion.id === cadena.id
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] hover:border-[var(--accent-primary)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-[var(--accent-text)]">
                        {cadena.norma.codigo}
                      </span>
                      <span className={`radar-badge ${estadoMeta.clase}`}>
                        <IconEstado className="h-3 w-3" aria-hidden="true" />
                        <span className="sr-only sm:not-sr-only">{estadoMeta.label}</span>
                      </span>
                    </div>
                    <div className="mt-1.5 text-xs font-semibold leading-snug text-[var(--text-primary)]">
                      {cadena.norma.titulo}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[10.5px] text-[var(--text-secondary)]">
                      <span>{ETIQUETAS_DIMENSION_PME[cadena.dimensionPme]}</span>
                      {cadena.exposicionUtm > 0 && (
                        <span className="font-mono font-semibold tabular-nums text-[var(--status-critical)]">
                          · {cadena.exposicionUtm.toLocaleString('es-CL')} UTM
                        </span>
                      )}
                    </div>
                  </button>

                  {/* Conector Bézier 1 -> 2 */}
                  <div className="hidden items-center justify-center lg:flex">
                    <ConectorBezierSVG estado={cadena.estadoCadena} activo={conectorActivo} />
                  </div>

                  {/* Columna 2: Nivel N0-N3 */}
                  <div className="flex flex-row items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 lg:flex-col lg:justify-center lg:text-center">
                    <span className="radar-meta-label lg:hidden">Nivel</span>
                    <span className={`radar-badge ${nivelMeta.clase} font-mono tabular-nums`}>
                      {nivelMeta.label}
                    </span>
                    <span className="text-[10.5px] text-[var(--text-secondary)]">
                      {cadena.estadoNorma === 'CUMPLE'
                        ? 'Norma al día'
                        : cadena.estadoNorma === 'INCUMPLIMIENTO'
                          ? 'Incumplimiento'
                          : 'En seguimiento'}
                    </span>
                  </div>

                  {/* Conector Bézier 2 -> 3 */}
                  <div className="hidden items-center justify-center lg:flex">
                    <ConectorBezierSVG
                      estado={cadena.estadoCadena}
                      activo={conectorActivo}
                      invertirCurva
                    />
                  </div>

                  {/* Columna 3: Acciones PME vinculadas */}
                  <div className="space-y-1.5">
                    {cadena.accionesVinculadas.length === 0 ? (
                      <div className="flex items-center gap-2 rounded-xl border border-dashed border-[var(--status-critical-border)] bg-[var(--status-critical-bg)] p-3 text-xs text-[var(--status-critical)]">
                        <Link2Off className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Sin acción PME vinculada en esta dimensión</span>
                      </div>
                    ) : (
                      cadena.accionesVinculadas.slice(0, 2).map((accion) => {
                        const accionDestacada =
                          resultadoSeleccion.haySeleccion &&
                          resultadoSeleccion.accionIds.has(accion.id);
                        return (
                          <button
                            key={accion.id}
                            type="button"
                            onClick={() => alternarSeleccion('ACCION', accion.id)}
                            aria-pressed={seleccion?.tipo === 'ACCION' && seleccion.id === accion.id}
                            className={`flex w-full flex-col rounded-xl border p-2.5 text-left transition-colors duration-150 ${
                              accionDestacada
                                ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] hover:border-[var(--accent-primary)]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[10.5px] font-bold text-[var(--accent-text)]">
                                {accion.codigo_accion}
                              </span>
                              <span className="font-mono text-[10.5px] font-semibold tabular-nums text-[var(--text-secondary)]">
                                {accion.avance_pedagogico_pct}% · N{accion.evidencia_nivel_maximo}
                              </span>
                            </div>
                            <span className="mt-1 line-clamp-1 text-xs font-medium text-[var(--text-primary)]">
                              {accion.nombre}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>

                  {/* Conector Bézier 3 -> 4 */}
                  <div className="hidden items-center justify-center lg:flex">
                    <ConectorBezierSVG estado={cadena.estadoCadena} activo={conectorActivo} />
                  </div>

                  {/* Columna 4: Respaldo / Verificación */}
                  <div className="flex flex-col justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
                    <div className="flex items-center gap-1.5">
                      {cadena.respaldo.estado === 'CUBIERTO' ? (
                        <FileCheck2
                          className="h-3.5 w-3.5 shrink-0 text-[var(--status-ok)]"
                          aria-hidden="true"
                        />
                      ) : cadena.respaldo.estado === 'PARCIAL' ? (
                        <AlertTriangle
                          className="h-3.5 w-3.5 shrink-0 text-[var(--status-warn)]"
                          aria-hidden="true"
                        />
                      ) : (
                        <ShieldAlert
                          className="h-3.5 w-3.5 shrink-0 text-[var(--status-critical)]"
                          aria-hidden="true"
                        />
                      )}
                      <span
                        className={`text-xs font-semibold ${
                          cadena.respaldo.estado === 'CUBIERTO'
                            ? 'text-[var(--status-ok)]'
                            : cadena.respaldo.estado === 'PARCIAL'
                              ? 'text-[var(--status-warn)]'
                              : 'text-[var(--status-critical)]'
                        }`}
                      >
                        {cadena.respaldo.etiqueta}
                      </span>
                    </div>
                    <p className="line-clamp-2 text-[11px] leading-snug text-[var(--text-secondary)]">
                      {cadena.respaldo.detalle}
                    </p>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
