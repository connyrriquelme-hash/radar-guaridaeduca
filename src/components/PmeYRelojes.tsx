import { Fragment, useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  FileCheck2,
  Loader2,
  Paperclip,
  Plus,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  AccionPmeSnapshot,
  CargoResponsable,
  ContextoEvaluacionInstitucional,
  DimensionPme,
  FuenteFinanciamiento,
  ProtocoloReloj,
} from '../shared/contracts/radar-v2-contracts';
import {
  calcularConcrecionRealAccion,
  calcularNivelImplementacionMineduc,
  ETIQUETAS_DIMENSION_PME,
} from '../shared/engine/evaluador-institucional';
import { exportarMatrizPmeCsv } from '../shared/utils/exportar-pme-csv';
import {
  CARGO_LABELS,
  NIVEL_MINEDUC_LABELS,
  formatClp,
} from './formatters';
import { TimelineRelojesLegales } from './TimelineRelojesLegales';
import { EvidenciasDocumentales } from './EvidenciasDocumentales';
import type { NotificarFn } from './ToastContainer';

interface PmeYRelojesProps {
  contexto: ContextoEvaluacionInstitucional;
  esColegioRealD1: boolean;
  autenticado: boolean;
  mesEscolar: number;
  onCambiarMesEscolar: (mes: number) => void;
  onAccionCreada: (accion: AccionPmeSnapshot) => void;
  onProtocoloCreado: (protocolo: ProtocoloReloj) => void;
  onAbrirNorma?: (referencia: string) => void;
  onNotificar?: NotificarFn;
  accionDestacadaId?: string | null;
}

const EVIDENCIA_BADGE: Record<0 | 1 | 2 | 3, { label: string; clase: string }> = {
  3: {
    label: 'N3 · Impacto (×1.00)',
    clase:
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/35',
  },
  2: {
    label: 'N2 · Implementación (×0.85)',
    clase:
      'bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-500/15 dark:text-purple-200 dark:border-[var(--accent-border)]',
  },
  1: {
    label: 'N1 · Papel/Trámite (×0.55)',
    clase:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/35',
  },
  0: {
    label: 'N0 · Sin Evidencia (×0.25)',
    clase:
      'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/35',
  },
};

export function PmeYRelojes({
  contexto,
  esColegioRealD1,
  autenticado,
  mesEscolar,
  onCambiarMesEscolar,
  onAccionCreada,
  onProtocoloCreado,
  onAbrirNorma,
  onNotificar,
  accionDestacadaId,
}: PmeYRelojesProps) {
  const [modalAccion, setModalAccion] = useState(false);
  const [modalProto, setModalProto] = useState(false);
  const [accionEvidenciaActiva, setAccionEvidenciaActiva] = useState<AccionPmeSnapshot | null>(null);
  const [accionExpandidaId, setAccionExpandidaId] = useState<string | null>(null);
  const [dimensionFiltro, setDimensionFiltro] = useState<'TODAS' | DimensionPme>('TODAS');
  const [horizonteReloj, setHorizonteReloj] = useState<'TODOS' | 15 | 30 | 60>('TODOS');
  const [guardando, setGuardando] = useState(false);

  const NORMA_POR_DIMENSION: Record<DimensionPme, { codigo: string; titulo: string }> = {
    GESTION_PEDAGOGICA: {
      codigo: 'DEC-67-EVALUACION',
      titulo: 'Decreto 67 / D.83 DUA / D.170 PIE',
    },
    LIDERAZGO: {
      codigo: 'GOB-CONSEJO-ESC',
      titulo: 'Decreto 24 Consejo Escolar y Cuenta Pública',
    },
    CONVIVENCIA_ESCOLAR: {
      codigo: 'SIE-CIRC-482',
      titulo: 'RICE (Circ. 482/860), Ley 21.809 y DEC (Circ. 586)',
    },
    GESTION_RECURSOS: {
      codigo: 'FIN-REND-SIE-SEP',
      titulo: 'Rendición SIE / Ley SEP 20.248 y Subvenciones',
    },
  };

  const protocolosConDias = contexto.protocolos_activos.map((proto) => {
    const diasRestantes = Math.max(0, 60 - proto.dias_transcurridos_investigacion);
    return { proto, diasRestantes };
  });

  const protocolosFiltrados = protocolosConDias.filter(({ diasRestantes }) => {
    if (horizonteReloj === 'TODOS') return true;
    return diasRestantes <= horizonteReloj;
  });

  useEffect(() => {
    if (!accionDestacadaId) return;
    setDimensionFiltro('TODAS');
    const timer = window.setTimeout(() => {
      const fila = document.querySelector<HTMLElement>(
        `[data-pme-accion-id="${CSS.escape(accionDestacadaId)}"]`
      );
      fila?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 100);
    return () => window.clearTimeout(timer);
  }, [accionDestacadaId]);

  const accionesFiltradas =
    dimensionFiltro === 'TODAS'
      ? contexto.acciones_pme
      : contexto.acciones_pme.filter((a) => a.dimension === dimensionFiltro);
  const [errorForm, setErrorForm] = useState<string | null>(null);

  // Estado formulario Acción PME
  const [accCodigo, setAccCodigo] = useState('PME-GP-09');
  const [accNombre, setAccNombre] = useState('Tutorías Focalizadas de Comprensión Lectora DIA');
  const [accDimension, setAccDimension] = useState<DimensionPme>('GESTION_PEDAGOGICA');
  const [accFuente, setAccFuente] = useState<FuenteFinanciamiento>(
    contexto.perfil.tiene_convenio_sep ? 'SEP' : 'RECURSOS_PROPIOS'
  );
  const [accCargo, setAccCargo] = useState<CargoResponsable>('UTP');
  const [accPlan, setAccPlan] = useState('15000000');
  const [accEjec, setAccEjec] = useState('9000000');
  const [accAvance, setAccAvance] = useState('65');
  const [accEvNivel, setAccEvNivel] = useState<0 | 1 | 2 | 3>(2);

  // Estado formulario Protocolo Anonimizado
  const [protoCodigo, setProtoCodigo] = useState('CONV-2026-099');
  const [protoTipo, setProtoTipo] =
    useState<ProtocoloReloj['tipo_protocolo']>('DESREGULACION_EMOCIONAL_DEC');
  const [protoDia1, setProtoDia1] = useState(true);
  const [protoSusp, setProtoSusp] = useState(false);
  const [protoDiasSusp, setProtoDiasSusp] = useState('0');
  const [protoMonitoreo, setProtoMonitoreo] = useState(true);
  const [protoResumen, setProtoResumen] = useState(
    'Activación preventiva en 5° Básico conforme Circular 586, sin datos personales.'
  );

  const guardarAccionPme = async () => {
    setErrorForm(null);
    setGuardando(true);
    const nuevaAccion: AccionPmeSnapshot = {
      id: `acc-${Date.now()}`,
      codigo_accion: accCodigo.trim().toUpperCase(),
      nombre: accNombre.trim(),
      dimension: accDimension,
      subdimension: 'Gestión Operativa PME',
      codigo_eid: 'EID-2026',
      fuente_financiamiento: accFuente,
      cargo_responsable: accCargo,
      presupuesto_planificado_clp: Math.max(0, Number(accPlan) || 0),
      presupuesto_ejecutado_clp: Math.max(0, Number(accEjec) || 0),
      avance_pedagogico_pct: Math.min(100, Math.max(0, Number(accAvance) || 0)),
      evidencia_nivel_maximo: accEvNivel,
      evidencias_resumen:
        accEvNivel === 3
          ? 'Evidencia de impacto DIA/SIMCE'
          : accEvNivel === 2
            ? 'Pauta de implementación MBE/UTP'
            : 'Registro documental inicial',
    };

    try {
      if (esColegioRealD1) {
        const res = await fetch('/api/pme/acciones', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            establecimiento_id: contexto.perfil.id,
            anio_escolar: contexto.anio_escolar,
            ...nuevaAccion,
          }),
        });
        const json = (await res.json()) as { ok?: boolean; id?: string; error?: string };
        if (!res.ok) {
          setErrorForm(json.error ?? 'Error al guardar acción PME en D1');
          return;
        }
        if (json.id) nuevaAccion.id = json.id;
      }

      onAccionCreada(nuevaAccion);
      setModalAccion(false);
    } catch {
      setErrorForm('Error de red al guardar acción PME.');
    } finally {
      setGuardando(false);
    }
  };

  const guardarProtocolo = async () => {
    setErrorForm(null);
    const codigoLimpio = protoCodigo.trim().toUpperCase();
    if (!/^[A-Z]{3,5}-\d{4}-\d{3,4}$/.test(codigoLimpio)) {
      setErrorForm('Formato anonimizado obligatorio (Ley 21.719): ej. CONV-2026-099');
      return;
    }

    setGuardando(true);
    const hoyIso = new Date().toISOString().slice(0, 10);
    const nuevoProto: ProtocoloReloj = {
      id: `prot-${Date.now()}`,
      codigo_caso_anonimo: codigoLimpio,
      tipo_protocolo: protoTipo,
      fecha_activacion: hoyIso,
      estado: 'ABIERTO',
      medida_proteccion_dia_1: protoDia1,
      tiene_suspension_cautelar: protoSusp,
      dias_habiles_suspension: protoSusp ? Math.max(0, Number(protoDiasSusp) || 0) : 0,
      monitoreo_pedagogico_suspension: protoMonitoreo,
      dias_transcurridos_investigacion: 1,
      es_expulsion_o_cancelacion: false,
      notificado_sie_seremi_5_dias: false,
      resumen_anonimo: protoResumen.trim(),
    };

    try {
      if (esColegioRealD1) {
        const res = await fetch('/api/protocolos', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            establecimiento_id: contexto.perfil.id,
            anio_escolar: contexto.anio_escolar,
            codigo_caso_anonimo: nuevoProto.codigo_caso_anonimo,
            tipo_protocolo: nuevoProto.tipo_protocolo,
            fecha_activacion: nuevoProto.fecha_activacion,
            medida_proteccion_dia_1: nuevoProto.medida_proteccion_dia_1,
            tiene_suspension_cautelar: nuevoProto.tiene_suspension_cautelar,
            dias_habiles_suspension: nuevoProto.dias_habiles_suspension,
            monitoreo_pedagogico_suspension: nuevoProto.monitoreo_pedagogico_suspension,
            es_expulsion_o_cancelacion: false,
            notificado_sie_seremi_5_dias: false,
            resumen_anonimo: nuevoProto.resumen_anonimo,
          }),
        });
        const json = (await res.json()) as { ok?: boolean; id?: string; error?: string };
        if (!res.ok) {
          setErrorForm(json.error ?? 'Error al registrar protocolo en D1');
          return;
        }
        if (json.id) nuevoProto.id = json.id;
      }

      onProtocoloCreado(nuevoProto);
      setModalProto(false);
    } catch {
      setErrorForm('Error de red al activar protocolo.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Tabla de Acciones PME con Nivel MINEDUC y Semáforo de Evidencia */}
      <div className="rounded-xl border radar-card border-[var(--border-subtle)] p-5">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <FileCheck2 className="h-5 w-5 text-[var(--accent)]" />
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Concreción Anual PME — Escala MINEDUC y Calidad de Evidencia
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Comparación entre ejecución financiera, nivel MINEDUC declarado y concreción real ponderada
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {contexto.movimientos_sie_sin_accion_pme_count > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 dark:border-red-500/35 dark:bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-300">
                <AlertCircle className="h-3.5 w-3.5" />
                {contexto.movimientos_sie_sin_accion_pme_count} egreso(s) sin acción PME ({formatClp(contexto.movimientos_sie_sin_accion_pme_clp)})
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                const archivo = exportarMatrizPmeCsv(contexto);
                onNotificar?.(
                  `Matriz PME exportada: ${archivo} (${contexto.acciones_pme.length} acciones)`,
                  'success'
                );
              }}
              disabled={contexto.acciones_pme.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-2)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition duration-150 hover:border-[var(--accent)] hover:text-[var(--accent-text)] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 print:hidden"
            >
              <Download className="h-3.5 w-3.5 text-[var(--accent)]" />
              Exportar CSV PME
            </button>
            <button
              type="button"
              onClick={() => {
                setErrorForm(null);
                setModalAccion(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-on)] transition duration-150 hover:bg-[var(--accent-hover)] active:scale-[0.99] print:hidden"
            >
              <Plus className="h-3.5 w-3.5" />
              Nueva Acción PME
            </button>
          </div>
        </div>

        {/* Chips interactivos de filtro rápido por dimensión PME */}
        <div className="mb-3 flex flex-wrap items-center gap-1.5 print:hidden">
          {(
            [
              ['TODAS', 'Todas las dimensiones', contexto.acciones_pme.length],
              [
                'GESTION_PEDAGOGICA',
                'Pedagógica',
                contexto.acciones_pme.filter((a) => a.dimension === 'GESTION_PEDAGOGICA').length,
              ],
              [
                'LIDERAZGO',
                'Liderazgo',
                contexto.acciones_pme.filter((a) => a.dimension === 'LIDERAZGO').length,
              ],
              [
                'CONVIVENCIA_ESCOLAR',
                'Convivencia',
                contexto.acciones_pme.filter((a) => a.dimension === 'CONVIVENCIA_ESCOLAR').length,
              ],
              [
                'GESTION_RECURSOS',
                'Recursos',
                contexto.acciones_pme.filter((a) => a.dimension === 'GESTION_RECURSOS').length,
              ],
            ] as const
          ).map(([dim, label, count]) => {
            const active = dimensionFiltro === dim;
            return (
              <button
                key={dim}
                type="button"
                onClick={() => setDimensionFiltro(dim)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${
                  active
                    ? 'bg-[var(--accent-primary)] text-[var(--accent-on)]'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span>{label}</span>
                <span
                  className={`rounded-full px-1.5 font-mono text-[10px] tabular-nums ${
                    active ? 'bg-white/20 text-current' : 'bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="radar-table-wrap">
          <table className="w-full min-w-[900px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                <th className="px-3.5 py-3">Acción PME / EID</th>
                <th className="whitespace-nowrap px-3 py-3">Fuente / Cargo</th>
                <th className="whitespace-nowrap px-3 py-3">Financiero</th>
                <th className="whitespace-nowrap px-3 py-3">Nivel MINEDUC</th>
                <th className="whitespace-nowrap px-3 py-3">Calidad Evidencia</th>
                <th className="whitespace-nowrap px-3.5 py-3 text-right">Concreción Real</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {accionesFiltradas.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-[var(--text-secondary)]">
                    Sin acciones PME para el filtro seleccionado.
                  </td>
                </tr>
              ) : (
                accionesFiltradas.map((accion) => {
                  const nivel = calcularNivelImplementacionMineduc(accion.avance_pedagogico_pct);
                  const nivelInfo = NIVEL_MINEDUC_LABELS[nivel];
                  const evInfo = EVIDENCIA_BADGE[accion.evidencia_nivel_maximo];
                  const concrecionReal = calcularConcrecionRealAccion(accion);
                  const pctFin =
                    accion.presupuesto_planificado_clp > 0
                      ? Math.round(
                          (accion.presupuesto_ejecutado_clp / accion.presupuesto_planificado_clp) *
                            100
                        )
                      : 0;

                  const esDestacada = Boolean(accionDestacadaId && accion.id === accionDestacadaId);
                  const expandida = accionExpandidaId === accion.id;
                  const normaRel = NORMA_POR_DIMENSION[accion.dimension];

                  return (
                    <Fragment key={accion.id}>
                      <tr
                        data-pme-accion-id={accion.id}
                        className={`align-top transition-colors duration-200 ${
                          esDestacada ? 'bg-[var(--accent-soft)] ring-1 ring-inset ring-[var(--accent-primary)]' : ''
                        }`}
                      >
                        <td className="px-3.5 py-3.5">
                          <div className="flex items-center gap-2 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() =>
                                setAccionExpandidaId((prev) =>
                                  prev === accion.id ? null : accion.id
                                )
                              }
                              aria-expanded={expandida}
                              aria-label={`Ver detalle inline de ${accion.codigo_accion}`}
                              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] transition hover:border-[var(--accent-primary)] hover:text-[var(--accent-text)] print:hidden"
                            >
                              {expandida ? (
                                <ChevronDown className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5" />
                              )}
                            </button>
                            <span className="font-mono text-[11px] font-semibold text-[var(--accent-text)]">
                              {accion.codigo_accion}
                            </span>
                          <span className="rounded bg-slate-200 dark:bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                            {accion.codigo_eid}
                          </span>
                        </div>
                        <div
                          className="mt-1 max-w-[280px] truncate font-medium text-[var(--text-primary)]"
                          title={accion.nombre}
                        >
                          {accion.nombre}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                          {ETIQUETAS_DIMENSION_PME[accion.dimension]} · {accion.subdimension}
                        </div>
                      </td>

                      <td className="py-3.5 pr-4 whitespace-nowrap">
                        <span className="inline-block rounded bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[11px] text-[var(--accent-text)]">
                          {accion.fuente_financiamiento}
                        </span>
                        <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
                          {CARGO_LABELS[accion.cargo_responsable]}
                        </div>
                      </td>

                      <td className="py-3.5 pr-4 whitespace-nowrap">
                        <div className="font-mono font-semibold text-[var(--text-primary)]">{pctFin}%</div>
                        <div className="mt-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
                          {formatClp(accion.presupuesto_ejecutado_clp)}
                        </div>
                        <div className="font-mono text-[10px] text-[var(--text-muted)]">
                          de {formatClp(accion.presupuesto_planificado_clp)}
                        </div>
                      </td>

                      <td className="py-3.5 pr-4 whitespace-nowrap">
                        <span className={`inline-block rounded border px-2 py-0.5 text-[11px] font-medium ${nivelInfo.clase}`}>
                          {nivelInfo.etiqueta} ({accion.avance_pedagogico_pct}%)
                        </span>
                        <div className="mt-1 text-[10px] text-[var(--text-secondary)]">
                          Tramo oficial {nivelInfo.rango}
                        </div>
                      </td>

                      <td className="py-3.5 pr-4">
                        <span className={`inline-block rounded border px-2 py-0.5 text-[11px] font-medium ${evInfo.clase}`}>
                          {evInfo.label}
                        </span>
                        <div className="mt-1 max-w-xs text-[11px] text-[var(--text-secondary)]">
                          {accion.evidencias_resumen}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setAccionEvidenciaActiva((prev) =>
                              prev?.id === accion.id ? null : accion
                            )
                          }
                          className={`mt-1.5 inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold transition print:hidden ${
                            accionEvidenciaActiva?.id === accion.id
                              ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                              : 'border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-text)]'
                          }`}
                        >
                          <Paperclip className="h-3 w-3" />
                          Evidencias
                        </button>
                      </td>

                        <td className="py-3.5 text-right whitespace-nowrap">
                          <span
                            className={`font-mono text-base font-bold ${
                              concrecionReal >= 70
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : concrecionReal >= 45
                                  ? 'text-amber-700 dark:text-amber-300'
                                  : 'text-red-700 dark:text-red-300'
                            }`}
                          >
                            {concrecionReal}%
                          </span>
                        </td>
                      </tr>
                      {expandida && (
                        <tr
                          data-pme-inline-detail={accion.id}
                          className="bg-[var(--bg-subtle)]/75"
                        >
                          <td colSpan={6} className="px-4 py-3.5">
                            <div className="grid grid-cols-1 gap-3 text-xs md:grid-cols-3">
                              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
                                <div className="radar-meta-label">Norma Legal Asociada</div>
                                <div className="mt-1 font-mono text-[11px] font-bold text-[var(--accent-text)]">
                                  {normaRel.codigo}
                                </div>
                                <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                                  {normaRel.titulo}
                                </p>
                                {onAbrirNorma && (
                                  <button
                                    type="button"
                                    onClick={() => onAbrirNorma(normaRel.codigo)}
                                    className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent-text)] hover:underline print:hidden"
                                  >
                                    <BookOpen className="h-3 w-3" />
                                    Abrir ficha legal SIE
                                  </button>
                                )}
                              </div>

                              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
                                <div className="radar-meta-label">Medio de Verificación</div>
                                <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-primary)]">
                                  {accion.evidencias_resumen || 'Sin resumen de verificador cargado.'}
                                </p>
                                <div className="mt-1.5 text-[10.5px] text-[var(--text-secondary)]">
                                  Dimensión: <strong>{ETIQUETAS_DIMENSION_PME[accion.dimension]}</strong>
                                </div>
                              </div>

                              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
                                <div className="radar-meta-label">Nivel N0–N3 y Concreción</div>
                                <div className="mt-1 flex items-center gap-2">
                                  <span className={`inline-block rounded border px-2 py-0.5 text-[10.5px] font-semibold ${evInfo.clase}`}>
                                    {evInfo.label}
                                  </span>
                                </div>
                                <p className="mt-1.5 font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                                  Declarado {accion.avance_pedagogico_pct}% → Real ponderado{' '}
                                  <strong className="text-[var(--text-primary)]">{concrecionReal}%</strong>
                                </p>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Panel desplegable de Evidencias R2 para la acción PME seleccionada */}
        {accionEvidenciaActiva && (
          <div className="mt-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                Respaldos documentales de{' '}
                <span className="font-mono text-[var(--accent-text)]">
                  {accionEvidenciaActiva.codigo_accion}
                </span>{' '}
                · {accionEvidenciaActiva.nombre}
              </div>
              <button
                type="button"
                onClick={() => setAccionEvidenciaActiva(null)}
                aria-label="Cerrar panel de evidencias PME"
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] print:hidden"
              >
                <X className="h-3 w-3" />
                Cerrar
              </button>
            </div>
            <EvidenciasDocumentales
              establecimientoId={contexto.perfil.id}
              entidadTipo="PME"
              entidadId={accionEvidenciaActiva.id}
              autenticado={autenticado}
              tituloSeccion={`Evidencias R2 · ${accionEvidenciaActiva.codigo_accion}`}
              onNotificar={onNotificar}
            />
          </div>
        )}
      </div>

      {/* 2. Línea de Tiempo Horizontal Interactiva de Relojes Legales (Marzo - Diciembre) */}
      <TimelineRelojesLegales
        mesEscolar={mesEscolar}
        onSeleccionarMes={onCambiarMesEscolar}
        onAbrirNorma={onAbrirNorma}
      />

      {/* 3. Panel de Protocolos Activos Anonimizados con Relojes Legales Ley 21.809 */}
      <div className="rounded-xl border radar-card border-[var(--border-subtle)] p-5">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-amber-600 dark:text-amber-400" />
            <div>
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Bitácora de Protocolos y Relojes Legales (Ley 21.809 / Circ. 482 & 586)
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Privacidad por diseño (Ley 21.719): 100% anonimizado mediante códigos de expediente, sin nombres ni RUTs
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Ley 21.719 Anonimizado
            </span>
            <button
              type="button"
              onClick={() => {
                setErrorForm(null);
                setModalProto(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-text)] transition hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" />
              Activar Protocolo Anonimizado
            </button>
          </div>
        </div>

        {/* Conmutador de horizonte temporal (Fase D7, print:hidden) */}
        <div
          className="mb-4 flex flex-wrap items-center gap-1.5 print:hidden"
          role="group"
          aria-label="Filtrar relojes legales por horizonte temporal"
        >
          {(
            [
              ['TODOS', 'Todos', protocolosConDias.length],
              [
                15,
                'Próximos 15 días',
                protocolosConDias.filter((p) => p.diasRestantes <= 15).length,
              ],
              [
                30,
                '30 días',
                protocolosConDias.filter((p) => p.diasRestantes <= 30).length,
              ],
              [
                60,
                '60 días',
                protocolosConDias.filter((p) => p.diasRestantes <= 60).length,
              ],
            ] as const
          ).map(([val, label, count]) => {
            const activo = horizonteReloj === val;
            return (
              <button
                key={String(val)}
                type="button"
                aria-pressed={activo}
                onClick={() => setHorizonteReloj(val)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                  activo
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-on)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span>{label}</span>
                <span
                  className={`rounded-full px-1.5 font-mono text-[10px] tabular-nums ${
                    activo ? 'bg-white/20 text-current' : 'bg-[var(--bg-surface)] text-[var(--text-primary)]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {protocolosFiltrados.length === 0 ? (
            <div className="rounded-lg border radar-surface-2 border-[var(--border-subtle)] p-4 text-xs text-[var(--text-secondary)] lg:col-span-2">
              Sin protocolos activos dentro del horizonte temporal seleccionado.
            </div>
          ) : (
            protocolosFiltrados.map(({ proto, diasRestantes: diasRestantesInv }) => {
              const suspExcedida =
                proto.tiene_suspension_cautelar && proto.dias_habiles_suspension > 15;
              const invExcedida = proto.dias_transcurridos_investigacion > 60;
              const faltaDia1 = !proto.medida_proteccion_dia_1;
              const faltaMonitoreo =
                proto.tiene_suspension_cautelar && !proto.monitoreo_pedagogico_suspension;
              const enRiesgo = suspExcedida || invExcedida || faltaDia1 || faltaMonitoreo;
              const pctTiempo = Math.min(
                100,
                Math.round((proto.dias_transcurridos_investigacion / 60) * 100)
              );

              return (
                <div
                  key={proto.id}
                  className={`rounded-xl border p-4 ${
                    enRiesgo
                      ? 'border-red-200 bg-red-50/70 dark:border-red-500/35 dark:bg-red-500/5'
                      : 'radar-surface-2 border-[var(--border-subtle)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-xs font-bold text-[var(--accent-text)]">
                        {proto.codigo_caso_anonimo}
                      </span>
                      <span className="text-xs font-medium text-[var(--text-secondary)]">
                        {proto.tipo_protocolo.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        enRiesgo
                          ? 'bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-300'
                          : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'
                      }`}
                    >
                      {enRiesgo ? 'Reloj Vencido / Alerta' : proto.estado}
                    </span>
                  </div>

                  <p className="mt-2 text-xs text-[var(--text-secondary)]">{proto.resumen_anonimo}</p>

                  {/* Barra visual de línea de tiempo comparativa (plazo legal 60 días) */}
                  <div className="mt-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
                    <div className="mb-1 flex items-center justify-between text-[11px]">
                      <span className="font-medium text-[var(--text-secondary)]">
                        Progreso plazo legal (60 días)
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                        Día {proto.dias_transcurridos_investigacion}/60 · Restan {diasRestantesInv}d
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${pctTiempo}%`,
                          backgroundColor:
                            invExcedida || diasRestantesInv <= 15
                              ? 'var(--status-critical)'
                              : diasRestantesInv <= 30
                                ? 'var(--status-warn)'
                                : 'var(--status-ok)',
                        }}
                      />
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                    <div className="rounded-lg border radar-card border-[var(--border-subtle)] p-2.5">
                      <div className="text-[var(--text-secondary)]">Medida Protección Día 1</div>
                      <div
                        className={`mt-0.5 flex items-center gap-1 font-semibold ${
                          proto.medida_proteccion_dia_1 ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'
                        }`}
                      >
                        {proto.medida_proteccion_dia_1 ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5" /> Registrada
                          </>
                        ) : (
                          <>
                            <AlertCircle className="h-3.5 w-3.5" /> Pendiente (Infracción)
                          </>
                        )}
                      </div>
                    </div>

                    <div className="rounded-lg border radar-card border-[var(--border-subtle)] p-2.5">
                      <div className="flex items-center justify-between gap-1 text-[var(--text-secondary)]">
                        <span>Plazo Investigación (Máx. 60d)</span>
                        <span
                          className="font-mono text-[10px] font-bold tabular-nums"
                          style={{
                            color: invExcedida
                              ? 'var(--status-critical)'
                              : diasRestantesInv <= 15
                                ? 'var(--status-warn)'
                                : 'var(--status-ok)',
                          }}
                        >
                          {invExcedida ? `+${Math.abs(diasRestantesInv)}d vencido` : `${diasRestantesInv}d restantes`}
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${Math.min(100, Math.round((proto.dias_transcurridos_investigacion / 60) * 100))}%`,
                            backgroundColor: invExcedida
                              ? 'var(--status-critical)'
                              : diasRestantesInv <= 15
                                ? 'var(--status-warn)'
                                : 'var(--status-ok)',
                          }}
                        />
                      </div>
                      <div className="mt-1 font-mono text-[10px] tabular-nums text-[var(--text-secondary)]">
                        {proto.dias_transcurridos_investigacion} de 60 días transcurridos
                      </div>
                    </div>

                    <div className="rounded-lg border radar-card border-[var(--border-subtle)] p-2.5">
                      <div className="text-[var(--text-secondary)]">Suspensión Cautelar (Máx. 15d)</div>
                      <div
                        className={`mt-0.5 font-mono font-semibold ${
                          suspExcedida ? 'text-red-700 dark:text-red-300' : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {proto.tiene_suspension_cautelar
                          ? `${proto.dias_habiles_suspension} / 15 días hábiles`
                          : 'Sin suspensión'}
                      </div>
                    </div>

                    <div className="rounded-lg border radar-card border-[var(--border-subtle)] p-2.5">
                      <div className="text-[var(--text-secondary)]">Monitoreo Pedagógico</div>
                      <div
                        className={`mt-0.5 font-semibold ${
                          faltaMonitoreo ? 'text-red-700 dark:text-red-300' : 'text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {!proto.tiene_suspension_cautelar
                          ? 'No requerido'
                          : proto.monitoreo_pedagogico_suspension
                            ? 'Activo y evidenciado'
                            : 'Faltante (Alerta SIE)'}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* 3. Control de Cupos PIE y FUDEI (Decreto 170) — Solo visible si tiene_pie === true */}
      {contexto.perfil.tiene_pie && (
        <div className="rounded-xl border radar-card border-[var(--border-subtle)] p-5">
          <div className="mb-4 flex items-center gap-2">
            <Users className="h-5 w-5 text-[var(--accent)]" />
            <div>
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Control de Cupos PIE y Vigencia FUDEI (Decreto Supremo N° 170)
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Tope legal por curso: máximo 2 NEEP y 5 NEET (salvo resolución excepcional SECREDUC)
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                  <th className="py-3 pr-4">Curso</th>
                  <th className="py-3 pr-4">NEEP (Máx. 2)</th>
                  <th className="py-3 pr-4">NEET (Máx. 5)</th>
                  <th className="py-3 pr-4">FUDEI Al Día / Vencidos</th>
                  <th className="py-3 pr-4">Horas Apoyo Aula</th>
                  <th className="py-3 text-right">Estado D.170</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {contexto.cursos_pie.map((curso) => {
                  const sobrecupoNeep =
                    curso.cantidad_neep > 2 && !curso.resolucion_excepcional_secreduc;
                  const sobrecupoNeet =
                    curso.cantidad_neet > 5 && !curso.resolucion_excepcional_secreduc;
                  const alertaFudei = curso.fudei_vencidos > 0;
                  const irregular = sobrecupoNeep || sobrecupoNeet || alertaFudei;

                  return (
                    <tr key={curso.id} className="hover:bg-[var(--bg-surface-2)]/70">
                      <td className="py-3 pr-4">
                        <span className="font-mono font-semibold text-[var(--text-primary)]">
                          {curso.curso_codigo}
                        </span>
                        <span className="ml-2 text-[11px] text-[var(--text-secondary)]">
                          {curso.nivel_educativo}
                        </span>
                      </td>
                      <td className="py-3 pr-4 font-mono">
                        <span className={sobrecupoNeep ? 'font-bold text-red-700 dark:text-red-300' : 'text-[var(--text-primary)]'}>
                          {curso.cantidad_neep} / 2
                        </span>
                      </td>
                      <td className="py-3 pr-4 font-mono">
                        <span className={sobrecupoNeet ? 'font-bold text-red-700 dark:text-red-300' : 'text-[var(--text-primary)]'}>
                          {curso.cantidad_neet} / 5
                        </span>
                      </td>
                      <td className="py-3 pr-4 font-mono">
                        <span className="text-emerald-700 dark:text-emerald-300">{curso.fudei_al_dia} al día</span>
                        <span className="mx-1.5 text-[var(--text-muted)]">/</span>
                        <span className={alertaFudei ? 'font-bold text-red-700 dark:text-red-300' : 'text-[var(--text-secondary)]'}>
                          {curso.fudei_vencidos} vencidos
                        </span>
                      </td>
                      <td className="py-3 pr-4 font-mono text-[var(--text-secondary)]">
                        {curso.horas_apoyo_aula_semanales} hrs/sem
                      </td>
                      <td className="py-3 text-right">
                        <span
                          className={`inline-block rounded border px-2 py-0.5 text-[11px] font-medium ${
                            irregular
                              ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/35 dark:bg-red-500/15 dark:text-red-300'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                          }`}
                        >
                          {irregular ? 'Irregularidad D.170' : 'Conforme D.170'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: + Nueva Acción PME */}
      {modalAccion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-xl border radar-card border-[var(--border-strong)] p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">Nueva Acción PME</h3>
              <button type="button" onClick={() => setModalAccion(false)} className="text-[var(--text-secondary)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
              <div>
                <label className="text-[var(--text-secondary)]">Código Acción</label>
                <input
                  value={accCodigo}
                  onChange={(e) => setAccCodigo(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="text-[var(--text-secondary)]">Dimensión PME</label>
                <select
                  value={accDimension}
                  onChange={(e) => setAccDimension(e.target.value as DimensionPme)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 text-[var(--text-primary)]"
                >
                  <option value="GESTION_PEDAGOGICA">Gestión Pedagógica</option>
                  <option value="LIDERAZGO">Liderazgo</option>
                  <option value="CONVIVENCIA_ESCOLAR">Convivencia Escolar</option>
                  <option value="GESTION_RECURSOS">Gestión de Recursos</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="text-[var(--text-secondary)]">Nombre de la Acción</label>
                <input
                  value={accNombre}
                  onChange={(e) => setAccNombre(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="text-[var(--text-secondary)]">Fuente</label>
                <select
                  value={accFuente}
                  onChange={(e) => setAccFuente(e.target.value as FuenteFinanciamiento)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 text-[var(--text-primary)]"
                >
                  <option value="SEP">SEP</option>
                  <option value="PIE">PIE</option>
                  <option value="SUBVENCION_GENERAL">Subvención General</option>
                  <option value="RECURSOS_PROPIOS">Recursos Propios</option>
                </select>
              </div>
              <div>
                <label className="text-[var(--text-secondary)]">Cargo Responsable</label>
                <select
                  value={accCargo}
                  onChange={(e) => setAccCargo(e.target.value as CargoResponsable)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 text-[var(--text-primary)]"
                >
                  {(['DIRECCION', 'UTP', 'INSPECTORIA', 'CONVIVENCIA', 'PIE', 'FINANZAS'] as CargoResponsable[]).map(
                    (c) => (
                      <option key={c} value={c}>
                        {CARGO_LABELS[c]}
                      </option>
                    )
                  )}
                </select>
              </div>
              <div>
                <label className="text-[var(--text-secondary)]">Presupuesto Planificado (CLP)</label>
                <input
                  type="number"
                  value={accPlan}
                  onChange={(e) => setAccPlan(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="text-[var(--text-secondary)]">Presupuesto Ejecutado (CLP)</label>
                <input
                  type="number"
                  value={accEjec}
                  onChange={(e) => setAccEjec(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="text-[var(--text-secondary)]">Avance Pedagógico (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={accAvance}
                  onChange={(e) => setAccAvance(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="text-[var(--text-secondary)]">Nivel Evidencia</label>
                <select
                  value={accEvNivel}
                  onChange={(e) => setAccEvNivel(Number(e.target.value) as 0 | 1 | 2 | 3)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 text-[var(--text-primary)]"
                >
                  <option value={3}>Nivel 3 · Impacto (×1.00)</option>
                  <option value={2}>Nivel 2 · Implementación (×0.85)</option>
                  <option value={1}>Nivel 1 · Papel/Trámite (×0.55)</option>
                  <option value={0}>Nivel 0 · Sin Evidencia (×0.25)</option>
                </select>
              </div>
            </div>
            {errorForm && (
              <div className="mt-3 rounded-lg border border-red-200 bg-red-50 dark:border-red-500/35 dark:bg-red-500/10 p-2.5 text-xs text-red-700 dark:text-red-300">
                {errorForm}
              </div>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalAccion(false)}
                className="rounded-lg border border-[var(--border-strong)] px-3.5 py-2 text-xs text-[var(--text-secondary)]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={guardando}
                onClick={() => void guardarAccionPme()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-on)]"
              >
                {guardando && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {esColegioRealD1 ? 'Guardar en D1' : 'Agregar a Simulación'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: + Activar Protocolo Anonimizado */}
      {modalProto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-xl border radar-card border-[var(--border-strong)] p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Activar Protocolo Anonimizado (Ley 21.719 / 21.809)
              </h3>
              <button type="button" onClick={() => setModalProto(false)} className="text-[var(--text-secondary)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
              <div>
                <label className="text-[var(--text-secondary)]">Código Anónimo (Sin nombre/RUT)</label>
                <input
                  value={protoCodigo}
                  onChange={(e) => setProtoCodigo(e.target.value)}
                  placeholder="CONV-2026-099"
                  className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="text-[var(--text-secondary)]">Tipo de Protocolo</label>
                <select
                  value={protoTipo}
                  onChange={(e) =>
                    setProtoTipo(e.target.value as ProtocoloReloj['tipo_protocolo'])
                  }
                  className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 text-[var(--text-primary)]"
                >
                  <option value="DESREGULACION_EMOCIONAL_DEC">DEC (Circular 586)</option>
                  <option value="MALTRATO_ACOSO_ESCOLAR">Maltrato / Acoso Escolar</option>
                  <option value="VIOLENCIA_ADULTO_ESTUDIANTE">Violencia Adulto-Estudiante</option>
                  <option value="VULNERACION_DERECHOS">Vulneración de Derechos</option>
                  <option value="AULA_SEGURA_EXPULSION">Aula Segura / Expulsión</option>
                  <option value="ACCIDENTE_ESCOLAR">Accidente Escolar</option>
                </select>
              </div>
              <div className="sm:col-span-2 flex flex-wrap gap-4 pt-1">
                <label className="flex items-center gap-2 text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    checked={protoDia1}
                    onChange={(e) => setProtoDia1(e.target.checked)}
                    className="accent-[var(--accent)]"
                  />
                  Medida de protección Día 1
                </label>
                <label className="flex items-center gap-2 text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    checked={protoSusp}
                    onChange={(e) => setProtoSusp(e.target.checked)}
                    className="accent-[var(--accent)]"
                  />
                  Con suspensión cautelar
                </label>
              </div>
              {protoSusp && (
                <>
                  <div>
                    <label className="text-[var(--text-secondary)]">Días hábiles suspensión (Máx. 15)</label>
                    <input
                      type="number"
                      value={protoDiasSusp}
                      onChange={(e) => setProtoDiasSusp(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono text-[var(--text-primary)]"
                    />
                  </div>
                  <div className="flex items-end pb-1.5">
                    <label className="flex items-center gap-2 text-[var(--text-primary)]">
                      <input
                        type="checkbox"
                        checked={protoMonitoreo}
                        onChange={(e) => setProtoMonitoreo(e.target.checked)}
                        className="accent-[var(--accent)]"
                      />
                      Monitoreo pedagógico activo
                    </label>
                  </div>
                </>
              )}
              <div className="sm:col-span-2">
                <label className="text-[var(--text-secondary)]">Resumen Anonimizado</label>
                <textarea
                  rows={2}
                  value={protoResumen}
                  onChange={(e) => setProtoResumen(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 text-[var(--text-primary)]"
                />
              </div>
            </div>
            {errorForm && (
              <div className="mt-3 rounded-lg border border-red-200 bg-red-50 dark:border-red-500/35 dark:bg-red-500/10 p-2.5 text-xs text-red-700 dark:text-red-300">
                {errorForm}
              </div>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalProto(false)}
                className="rounded-lg border border-[var(--border-strong)] px-3.5 py-2 text-xs text-[var(--text-secondary)]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={guardando}
                onClick={() => void guardarProtocolo()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-on)]"
              >
                {guardando && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {esColegioRealD1 ? 'Registrar en D1' : 'Activar en Simulación'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
