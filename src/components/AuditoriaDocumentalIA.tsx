import { useEffect, useMemo, useState, type DragEvent } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileCheck,
  FileWarning,
  History,
  Loader2,
  Pencil,
  Printer,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingDown,
  UploadCloud,
} from 'lucide-react';
import { ScoreRingSVG } from './RadarChartSVG';
import type {
  AuditoriaCoherenciaGemini,
  CargoResponsable,
  EstadoResolucionHallazgo,
  PerfilEstablecimiento,
  TipoDocumentoAuditoria,
} from '../shared/contracts/radar-v2-contracts';
import {
  SAMPLE_AUDITORIA_GEMINI_FASE2,
  SET_DOCUMENTOS_PRUEBA_FALLAS_REALES,
  UTM_REFERENCIA_CL_2026,
} from '../shared/data/demo-establecimientos';
import {
  extraerDocumentoEnCliente,
  procesarTextoSinteticoComoDocumento,
  type DocumentoProcesadoCliente,
} from '../utils/pdf-extractor';
import { CARGO_LABELS, DEPENDENCIA_LABELS, formatClp } from './formatters';
import { HistorialAuditoriasIA } from './HistorialAuditoriasIA';
import { exportarPlanMitigacionCsv } from '../shared/utils/exportar-pme-csv';

export interface HallazgoConEstado {
  id: string;
  codigo_hallazgo: string;
  tipo_hallazgo: AuditoriaCoherenciaGemini['hallazgos'][number]['tipo_hallazgo'];
  severidad: 'CRITICA' | 'ALTA' | 'MEDIA' | 'BAJA';
  documento_origen: TipoDocumentoAuditoria;
  referencia_pagina: string;
  articulo_referencia: string;
  norma_relacionada: string;
  descripcion: string;
  cita_textual_relevante: string;
  recomendacion_accionable: string;
  clausula_remedial_consejo_escolar: string;
  cargo_responsable: CargoResponsable;
  utm_max_estimada: number;
  estado_resolucion: EstadoResolucionHallazgo;
}

export interface ResultadoAuditoriaUI {
  auditoria_id: string;
  modelo_ia?: string;
  es_ejemplo_local?: boolean;
  persistido_en_d1: boolean;
  exposicion_utm_max: number;
  exposicion_clp_max: number;
  auditoria: AuditoriaCoherenciaGemini;
  hallazgos: HallazgoConEstado[];
}

interface AuditoriaDocumentalIAProps {
  perfil: PerfilEstablecimiento;
  motorIaInfo?: { proveedor: 'groq' | 'gemini' | 'ninguno'; modelo: string | null };
  resultadoActual: ResultadoAuditoriaUI | null;
  onResultadoCambio: (res: ResultadoAuditoriaUI) => void;
  onExportarPdf: () => void;
  onRequiereLogin?: () => void;
  onNotificar?: (mensaje: string, tipo?: 'success' | 'info') => void;
  onAbrirNorma?: (referencia: string) => void;
}

const SLOTS_CARGA: {
  tipo: TipoDocumentoAuditoria;
  etiquetaCorta: string;
  titulo: string;
  subtitulo: string;
}[] = [
  {
    tipo: 'PEI',
    etiquetaCorta: 'PEI',
    titulo: 'Proyecto Educativo (PEI)',
    subtitulo: 'Sellos, Misión, Visión y Enfoque Inclusivo',
  },
  {
    tipo: 'RICE',
    etiquetaCorta: 'RICE',
    titulo: 'Reglamento Interno (RICE)',
    subtitulo: 'Circ. 482/860 · Ley 21.809 · Ley 21.801 · Circ. 586',
  },
  {
    tipo: 'REGLAMENTO_EVALUACION_D67',
    etiquetaCorta: 'D.67',
    titulo: 'Reglamento Evaluación (D.67)',
    subtitulo: 'Evaluación formativa, eximición y repitencia',
  },
  {
    tipo: 'PME_PDF',
    etiquetaCorta: 'PME / PGCE',
    titulo: 'PME / PGCE Anual',
    subtitulo: 'Objetivos EID, acciones SEP/PIE y verificadores',
  },
];

const ESTADOS_RESOLUCION: { valor: EstadoResolucionHallazgo; label: string }[] = [
  { valor: 'ABIERTO', label: 'Abierto' },
  { valor: 'EN_CONSEJO_ESCOLAR', label: 'En Consejo Escolar' },
  { valor: 'RESUELTO', label: 'Resuelto' },
  { valor: 'DESCARTADO', label: 'Descartado' },
];

const PASOS_EJECUCION_IA = [
  '1. Validando textos anonimizados',
  '2. Cruzando normativa SIE 2026',
  '3. Calculando exposición UTM',
  '4. Redactando cláusulas remediales',
];

export function AuditoriaDocumentalIA({
  perfil,
  motorIaInfo,
  resultadoActual,
  onResultadoCambio,
  onExportarPdf,
  onRequiereLogin,
  onNotificar,
  onAbrirNorma,
}: AuditoriaDocumentalIAProps) {
  const [docs, setDocs] = useState<Partial<Record<TipoDocumentoAuditoria, DocumentoProcesadoCliente>>>({});
  const [subVista, setSubVista] = useState<'activa' | 'historial'>('activa');
  const [procesandoSlot, setProcesandoSlot] = useState<TipoDocumentoAuditoria | null>(null);
  const [ejecutandoIa, setEjecutandoIa] = useState(false);
  const [pasoStepper, setPasoStepper] = useState(0);
  const [editarDocs, setEditarDocs] = useState(false);
  const [errorApi, setErrorApi] = useState<{ mensaje: string; instrucciones?: string } | null>(null);
  const [severidadFiltro, setSeveridadFiltro] = useState<'TODAS' | 'CRITICA' | 'ALTA' | 'MEDIA' | 'BAJA'>('TODAS');
  const [cargoFiltro, setCargoFiltro] = useState<'TODOS' | CargoResponsable>('TODOS');
  const [expandidos, setExpandidos] = useState<Record<string, boolean>>({});
  const [copiadoId, setCopiadoId] = useState<string | null>(null);
  const [historialCount, setHistorialCount] = useState<number>(0);

  // Avance animado del stepper mientras corre el motor IA
  useEffect(() => {
    if (!ejecutandoIa) {
      setPasoStepper(0);
      return;
    }
    setPasoStepper(0);
    const interval = setInterval(() => {
      setPasoStepper((prev) => (prev < PASOS_EJECUCION_IA.length - 1 ? prev + 1 : prev));
    }, 1800);
    return () => clearInterval(interval);
  }, [ejecutandoIa]);

  // Colapsar dock automáticamente al obtener un resultado de auditoría
  useEffect(() => {
    if (resultadoActual) {
      setEditarDocs(false);
    }
  }, [resultadoActual?.auditoria_id]);

  useEffect(() => {
    let cancelado = false;
    fetch(`/api/auditorias/${encodeURIComponent(perfil.id)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { auditorias?: unknown[] } | null) => {
        if (!cancelado && json?.auditorias) {
          setHistorialCount(json.auditorias.length);
        }
      })
      .catch(() => {});
    return () => {
      cancelado = true;
    };
  }, [perfil.id, resultadoActual?.auditoria_id]);

  const listaDocs = useMemo(
    () => Object.values(docs).filter((d): d is DocumentoProcesadoCliente => Boolean(d)),
    [docs]
  );

  const totalPiiAnonimizado = useMemo(
    () => listaDocs.reduce((acc, d) => acc + d.pii_anonimizado_count, 0),
    [listaDocs]
  );

  const totalPaginasCargadas = useMemo(
    () => listaDocs.reduce((acc, d) => acc + d.total_paginas, 0),
    [listaDocs]
  );

  // Simulador vivo de mitigación UTM según estado de resolución de hallazgos
  const simulacionUtm = useMemo(() => {
    if (!resultadoActual) {
      return { totalUtm: 0, vigenteUtm: 0, mitigadaUtm: 0, vigenteClp: 0, pctReduccion: 0 };
    }
    let totalUtm = 0;
    let mitigadaUtm = 0;
    for (const h of resultadoActual.hallazgos) {
      const utm = Math.max(0, h.utm_max_estimada);
      totalUtm += utm;
      if (h.estado_resolucion === 'RESUELTO' || h.estado_resolucion === 'DESCARTADO') {
        mitigadaUtm += utm;
      }
    }
    const vigenteUtm = Math.max(0, totalUtm - mitigadaUtm);
    const pctReduccion = totalUtm > 0 ? Math.round((mitigadaUtm / totalUtm) * 100) : 0;
    return {
      totalUtm,
      vigenteUtm,
      mitigadaUtm,
      vigenteClp: vigenteUtm * UTM_REFERENCIA_CL_2026,
      pctReduccion,
    };
  }, [resultadoActual]);

  const conteoSeveridad = useMemo(() => {
    const base = { CRITICA: 0, ALTA: 0, MEDIA: 0, BAJA: 0 };
    if (!resultadoActual) return base;
    for (const h of resultadoActual.hallazgos) {
      base[h.severidad] += 1;
    }
    return base;
  }, [resultadoActual]);

  const manejarArchivo = async (file: File, tipo: TipoDocumentoAuditoria) => {
    setErrorApi(null);
    setProcesandoSlot(tipo);
    try {
      const procesado = await extraerDocumentoEnCliente(file, tipo);
      setDocs((prev) => ({ ...prev, [tipo]: procesado }));
    } catch (err) {
      setErrorApi({
        mensaje: `No se pudo leer ${file.name}: ${err instanceof Error ? err.message : 'formato inválido'}`,
      });
    } finally {
      setProcesandoSlot(null);
    }
  };

  const manejarDrop = (e: DragEvent<HTMLDivElement>, tipo: TipoDocumentoAuditoria) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void manejarArchivo(file, tipo);
    }
  };

  const cargarSetDePrueba = async () => {
    setErrorApi(null);
    const nuevos: Partial<Record<TipoDocumentoAuditoria, DocumentoProcesadoCliente>> = {};
    for (const item of SET_DOCUMENTOS_PRUEBA_FALLAS_REALES) {
      nuevos[item.tipo_documento] = await procesarTextoSinteticoComoDocumento(
        item.tipo_documento,
        item.nombre_archivo,
        item.total_paginas,
        item.texto_crudo
      );
    }
    setDocs(nuevos);
  };

  const cargarEjemploResultadoLocal = () => {
    const utmMax = SAMPLE_AUDITORIA_GEMINI_FASE2.hallazgos.reduce(
      (s, h) => s + h.utm_max_estimada,
      0
    );
    onResultadoCambio({
      auditoria_id: 'demo-preview-fase2',
      es_ejemplo_local: true,
      persistido_en_d1: false,
      exposicion_utm_max: utmMax,
      exposicion_clp_max: utmMax * UTM_REFERENCIA_CL_2026,
      auditoria: { ...SAMPLE_AUDITORIA_GEMINI_FASE2, establecimiento_rbd: perfil.rbd },
      hallazgos: SAMPLE_AUDITORIA_GEMINI_FASE2.hallazgos.map((h, i) => ({
        id: `demo-h-${i + 1}`,
        ...h,
        estado_resolucion: 'ABIERTO',
      })),
    });
  };

  const ejecutarAuditoriaConGemini = async () => {
    if (listaDocs.length === 0) return;
    setEjecutandoIa(true);
    setErrorApi(null);

    try {
      const res = await fetch('/api/auditoria/ejecutar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          perfil,
          anio_escolar: 2026,
          utm_referencia_clp: UTM_REFERENCIA_CL_2026,
          documentos: listaDocs.map((d) => ({
            tipo_documento: d.tipo_documento,
            nombre_archivo: d.nombre_archivo,
            total_paginas: d.total_paginas,
            sha256_archivo: d.sha256_archivo,
            texto_extraido: d.texto_extraido,
            pii_anonimizado_count: d.pii_anonimizado_count,
            secciones: d.secciones,
          })),
        }),
      });

      if (res.status === 401) {
        onRequiereLogin?.();
        return;
      }

      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        instrucciones?: string;
        auditoria_id?: string;
        modelo_ia?: string;
        persistido_en_d1?: boolean;
        exposicion_resumen?: { utm_max: number; clp_max: number };
        auditoria?: AuditoriaCoherenciaGemini;
        hallazgos?: HallazgoConEstado[];
      };

      if (!res.ok || !json.auditoria || !json.hallazgos) {
        setErrorApi({
          mensaje: json.error ?? 'Error al ejecutar la auditoría documental con IA.',
          instrucciones: json.instrucciones,
        });
        return;
      }

      onResultadoCambio({
        auditoria_id: json.auditoria_id ?? `aud-${Date.now()}`,
        modelo_ia: json.modelo_ia,
        persistido_en_d1: Boolean(json.persistido_en_d1),
        exposicion_utm_max: json.exposicion_resumen?.utm_max ?? 0,
        exposicion_clp_max: json.exposicion_resumen?.clp_max ?? 0,
        auditoria: json.auditoria,
        hallazgos: json.hallazgos,
      });
    } catch {
      setErrorApi({
        mensaje:
          'No se pudo conectar con /api/auditoria/ejecutar. Asegúrate de ejecutar la app con `npx wrangler pages dev dist`.',
      });
    } finally {
      setEjecutandoIa(false);
    }
  };

  const cambiarEstadoHallazgo = async (
    hallazgoId: string,
    nuevoEstado: EstadoResolucionHallazgo
  ) => {
    if (!resultadoActual) return;
    const actualizados = resultadoActual.hallazgos.map((h) =>
      h.id === hallazgoId ? { ...h, estado_resolucion: nuevoEstado } : h
    );
    onResultadoCambio({ ...resultadoActual, hallazgos: actualizados });
    const etiquetaEstado =
      ESTADOS_RESOLUCION.find((e) => e.valor === nuevoEstado)?.label ?? nuevoEstado;
    onNotificar?.(`Estado actualizado a "${etiquetaEstado}" · Exposición UTM recalculada`);

    // Si es vista de ejemplo local o no persistida en D1, evitar PATCH innecesario que devuelve 401 sin sesión
    if (resultadoActual.es_ejemplo_local || !resultadoActual.persistido_en_d1) {
      return;
    }

    try {
      await fetch(`/api/hallazgos/${encodeURIComponent(hallazgoId)}/estado`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          estado_resolucion: nuevoEstado,
          establecimiento_id: perfil.id,
        }),
      });
    } catch {
      // Mantiene estado optimista en sesión local
    }
  };

  const copiarClausula = async (id: string, texto: string) => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiadoId(id);
      onNotificar?.('Cláusula remedial copiada al portapapeles');
      setTimeout(() => setCopiadoId(null), 2000);
    } catch {
      // Clipboard no disponible
    }
  };

  const hallazgosFiltrados = useMemo(() => {
    if (!resultadoActual) return [];
    return resultadoActual.hallazgos.filter((h) => {
      if (severidadFiltro !== 'TODAS' && h.severidad !== severidadFiltro) return false;
      if (cargoFiltro !== 'TODOS' && h.cargo_responsable !== cargoFiltro) return false;
      return true;
    });
  }, [resultadoActual, severidadFiltro, cargoFiltro]);

  return (
    <div className="space-y-6">
      {/* Encabezado y Acciones Rápidas */}
      <div className="rounded-xl border radar-card border-[var(--accent-border)] bg-gradient-to-r from-[var(--accent-soft)] via-[var(--bg-surface)] to-[var(--bg-surface)] p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="rounded-lg bg-[var(--accent-soft)] p-2.5 text-[var(--accent-text)]">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Auditor Documental Cruzado con IA (Cruce Normativo Inteligente)
                </h2>
                <span className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent-text)]">
                  Motor IA:{' '}
                  {motorIaInfo?.modelo
                    ? motorIaInfo.modelo
                    : motorIaInfo?.proveedor === 'groq'
                      ? 'Groq'
                      : motorIaInfo?.proveedor === 'gemini'
                        ? 'Gemini'
                        : 'Sin configurar'}
                </span>
                <span className="rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                  Ley 21.719 PII Scrubber Activo
                </span>
                {historialCount > 0 && (
                  <span className="rounded-full border radar-surface-2 border-[var(--border-subtle)] px-2.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                    {historialCount} auditoría(s) en D1
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                Extrae PDFs localmente en tu navegador, verifica integridad documental y anonimiza RUTs, correos y teléfonos antes de auditar coherencia PEI · RICE · D.67 · PME.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void cargarSetDePrueba()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-2 text-xs font-semibold text-[var(--accent-text)] transition hover:opacity-90"
            >
              <FileWarning className="h-4 w-4" />
              Cargar set de documentos de prueba con fallas reales
            </button>
            <button
              type="button"
              disabled={!resultadoActual}
              onClick={() => {
                if (!resultadoActual) return;
                const archivo = exportarPlanMitigacionCsv(perfil, resultadoActual.hallazgos);
                onNotificar?.(`Plan de Mitigación descargado (${archivo})`);
              }}
              title={
                resultadoActual
                  ? 'Exportar plan de mitigación para Excel Chile (.csv)'
                  : 'Ejecuta o carga una auditoría para exportar el plan CSV'
              }
              className="inline-flex items-center gap-1.5 rounded-lg border radar-card border-[var(--border-strong)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-45 print:hidden"
            >
              <Download className="h-4 w-4 text-[var(--accent)]" />
              Exportar Plan Mitigación (.csv)
            </button>
            <button
              type="button"
              disabled={!resultadoActual}
              onClick={onExportarPdf}
              title={
                resultadoActual
                  ? 'Exportar informe ejecutivo en formato PDF A4'
                  : 'Ejecuta o carga una auditoría para exportar el informe'
              }
              className="inline-flex items-center gap-1.5 rounded-lg border radar-card border-[var(--border-strong)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-45 print:hidden"
            >
              <Printer className="h-4 w-4 text-[var(--accent)]" />
              Exportar Informe Ejecutivo (PDF)
            </button>
          </div>
        </div>

        {/* Sub-pestañas: Auditoría Activa vs. Historial Comparativo */}
        <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--border-subtle)] pt-3 print:hidden">
          <button
            type="button"
            onClick={() => setSubVista('activa')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              subVista === 'activa'
                ? 'bg-[var(--accent)] text-[var(--accent-on)]'
                : 'border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Auditoría Cruzada Activa
          </button>
          <button
            type="button"
            onClick={() => setSubVista('historial')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              subVista === 'historial'
                ? 'bg-[var(--accent)] text-[var(--accent-on)]'
                : 'border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Historial Comparativo y Mitigación
          </button>
        </div>
      </div>

      {subVista === 'historial' ? (
        <HistorialAuditoriasIA
          establecimientoId={perfil.id}
          refreshKey={`${resultadoActual?.auditoria_id ?? 'none'}-${simulacionUtm.mitigadaUtm}`}
        />
      ) : (
        <>

      {/* Dock Colapsable de Documentos o Slots Drag-and-Drop */}
      {resultadoActual && !editarDocs && !ejecutandoIa ? (
        <div className="radar-card flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] px-4 py-3 text-xs transition-colors duration-200">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
              <FileCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              {listaDocs.length > 0 ? `${listaDocs.length}/4 documentos` : 'Set auditado'}
            </span>
            {totalPaginasCargadas > 0 && (
              <span className="text-[var(--text-secondary)]">
                · <strong className="text-[var(--text-primary)]">{totalPaginasCargadas}</strong> págs
              </span>
            )}
            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              {totalPiiAnonimizado} datos PII protegidos
            </span>
          </div>
          <button
            type="button"
            onClick={() => setEditarDocs(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-2)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent)]"
          >
            <Pencil className="h-3.5 w-3.5 text-[var(--accent)]" />
            Editar documentos
          </button>
        </div>
      ) : (
      <div className="rounded-xl border radar-card border-[var(--border-subtle)] p-5">
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              1. Carga de Documentos Institucionales ({listaDocs.length}/4 cargados)
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Arrastra archivos <code>.pdf</code>, <code>.txt</code> o <code>.md</code> o usa el set de prueba con fallas reales
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {totalPiiAnonimizado > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                <ShieldCheck className="h-4 w-4" />
                {totalPiiAnonimizado} dato(s) personal(es) anonimizado(s) en cliente
              </span>
            )}
            {resultadoActual && (
              <button
                type="button"
                onClick={() => setEditarDocs(false)}
                className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-2)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Ocultar carga
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {SLOTS_CARGA.map((slot) => {
            const cargado = docs[slot.tipo];
            const cargando = procesandoSlot === slot.tipo;

            return (
              <div
                key={slot.tipo}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => manejarDrop(e, slot.tipo)}
                className={`flex flex-col justify-between rounded-xl border p-4 transition ${
                  cargado
                    ? 'border-emerald-300 bg-emerald-50/70 dark:border-emerald-500/40 dark:bg-emerald-500/5'
                    : 'border-dashed border-[var(--border-strong)] bg-[var(--bg-surface-2)] hover:border-[var(--accent)]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="rounded bg-slate-200 dark:bg-zinc-800 px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent-text)]">
                      {slot.etiquetaCorta}
                    </span>
                    {cargado && (
                      <button
                        type="button"
                        onClick={() =>
                          setDocs((prev) => {
                            const copia = { ...prev };
                            delete copia[slot.tipo];
                            return copia;
                          })
                        }
                        className="text-[var(--text-secondary)] hover:text-red-600 dark:text-red-400"
                        title="Quitar documento"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <h4 className="mt-2 text-sm font-medium text-[var(--text-primary)]">{slot.titulo}</h4>
                  <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{slot.subtitulo}</p>
                </div>

                {cargado ? (
                  <div className="mt-3 space-y-1.5 border-t border-emerald-500/20 pt-3 text-[11px]">
                    <div className="flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-300 truncate">
                      <FileCheck className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{cargado.nombre_archivo}</span>
                    </div>
                    <div className="flex items-center justify-between font-mono text-[10px] text-[var(--text-secondary)]">
                      <span>{cargado.total_paginas} pág(s)</span>
                      <span>SHA: {cargado.sha256_archivo.slice(0, 10)}…</span>
                    </div>
                    <div className="text-[10px] text-emerald-700 dark:text-emerald-300/90">
                      PII anonimizado: {cargado.pii_anonimizado_count} (RUT: {cargado.estadisticas_pii.ruts}, Email: {cargado.estadisticas_pii.emails}, Tel: {cargado.estadisticas_pii.telefonos})
                    </div>
                  </div>
                ) : (
                  <label className="mt-4 flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--accent-border)]">
                    {cargando ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent)]" />
                        Extrayendo páginas...
                      </>
                    ) : (
                      <>
                        <UploadCloud className="h-3.5 w-3.5 text-[var(--accent)]" />
                        Subir PDF / TXT
                      </>
                    )}
                    <input
                      type="file"
                      accept=".pdf,.txt,.md"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void manejarArchivo(f, slot.tipo);
                        e.target.value = '';
                      }}
                    />
                  </label>
                )}
              </div>
            );
          })}
        </div>

        {/* Botón de Ejecución IA */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
          <div className="text-xs text-[var(--text-secondary)]">
            Auditará para <strong className="text-[var(--text-primary)]">{perfil.nombre}</strong> (
            {DEPENDENCIA_LABELS[perfil.dependencia]})
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={cargarEjemploResultadoLocal}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:border-zinc-500"
            >
              Ver ejemplo de salida IA
            </button>
            <button
              type="button"
              disabled={listaDocs.length === 0 || ejecutandoIa}
              onClick={() => void ejecutarAuditoriaConGemini()}
              className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-on)] transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {ejecutandoIa ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Auditando con IA...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Ejecutar Auditoría Cruzada con IA
                </>
              )}
            </button>
          </div>
        </div>

        {/* Stepper Animado en Ejecución */}
        {ejecutandoIa && (
          <div className="mt-4 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-4">
            <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold text-[var(--accent-text)]">
              <Loader2 className="h-4 w-4 animate-spin" />
              Ejecutando auditoría normativa cruzada en tiempo real...
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {PASOS_EJECUCION_IA.map((etiqueta, idx) => {
                const completado = idx < pasoStepper;
                const activo = idx === pasoStepper;
                return (
                  <div
                    key={etiqueta}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-[11px] font-medium transition-all duration-300 ${
                      completado
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300'
                        : activo
                          ? 'border-[var(--accent)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 text-[var(--text-secondary)] opacity-70'
                    }`}
                  >
                    {completado ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    ) : activo ? (
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--accent)]" />
                    ) : (
                      <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--border-strong)]" />
                    )}
                    <span>{etiqueta}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {errorApi && (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-500/10 p-4 text-xs text-amber-900 dark:text-amber-200">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <div>
                <p className="font-semibold">{errorApi.mensaje}</p>
                {errorApi.instrucciones && (
                  <p className="mt-1 text-amber-800 dark:text-amber-200/80">{errorApi.instrucciones}</p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
      )}

      {/* Panel de Resultados de Auditoría IA */}
      {resultadoActual && (
        <div className="space-y-6">
          {/* 3 Anillos SVG de Puntaje + Simulador Vivo de Mitigación UTM */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              {
                label: 'Coherencia Global',
                valor: resultadoActual.auditoria.puntaje_coherencia_global,
                desc: 'Alineación cruzada PEI · RICE · D.67 · PME',
              },
              {
                label: 'Cumplimiento Normativo',
                valor: resultadoActual.auditoria.puntaje_cumplimiento_normativo,
                desc: 'Circ. 482/860, 586, Ley 21.801 y 21.809',
              },
              {
                label: 'Coherencia Inclusiva',
                valor: resultadoActual.auditoria.puntaje_coherencia_inclusiva,
                desc: 'DUA D.83, Ley TEA, D.67 y enfoque formativo',
              },
            ].map((g) => (
              <div
                key={g.label}
                className="radar-card flex items-center gap-4 rounded-xl border border-[var(--border-subtle)] p-5 transition-colors duration-200"
              >
                <ScoreRingSVG valor={g.valor} />
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">{g.label}</span>
                  <p className="mt-1 text-[11px] leading-snug text-[var(--text-secondary)]">
                    {g.desc}
                  </p>
                </div>
              </div>
            ))}

            {/* Simulador Vivo de Mitigación UTM */}
            <div className="radar-card rounded-xl border border-red-200 p-5 transition-colors duration-200 dark:border-red-500/30">
              <div className="flex items-center justify-between text-xs font-medium text-red-700 dark:text-red-300">
                <span>Exposición SIE Detectada</span>
                {resultadoActual.persistido_en_d1 && (
                  <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
                    Guardado D1
                  </span>
                )}
              </div>
              <div className="mt-1.5 flex items-baseline justify-between gap-2">
                <span className="font-mono text-2xl font-bold text-red-700 transition-all duration-300 dark:text-red-300">
                  {simulacionUtm.vigenteUtm.toLocaleString('es-CL')} UTM
                </span>
                <span className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                  Riesgo vigente
                </span>
              </div>
              <div className="mt-0.5 font-mono text-xs font-semibold text-[var(--text-primary)]">
                {formatClp(simulacionUtm.vigenteClp)} máx.
              </div>

              {simulacionUtm.mitigadaUtm > 0 ? (
                <div className="mt-2.5 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    <span className="inline-flex items-center gap-1">
                      <TrendingDown className="h-3.5 w-3.5" />
                      -{simulacionUtm.mitigadaUtm.toLocaleString('es-CL')} UTM subsanadas
                    </span>
                    <span className="font-mono">{simulacionUtm.pctReduccion}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                      style={{ width: `${simulacionUtm.pctReduccion}%` }}
                    />
                  </div>
                </div>
              ) : (
                <p className="mt-2 text-[11px] text-[var(--text-secondary)]">
                  Cambia el estado de hallazgos a "Resuelto" para simular la reducción de riesgo.
                </p>
              )}
            </div>
          </div>

          {/* Barra Horizontal Segmentada Interactiva por Severidad */}
          {resultadoActual.hallazgos.length > 0 && (
            <div className="radar-card rounded-xl border border-[var(--border-subtle)] p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[var(--text-primary)]">
                  Distribución por Severidad (haz clic en un segmento para filtrar)
                </span>
                {severidadFiltro !== 'TODAS' && (
                  <button
                    type="button"
                    onClick={() => setSeveridadFiltro('TODAS')}
                    className="text-[11px] font-semibold text-[var(--accent-text)] hover:underline"
                  >
                    Ver todas ({resultadoActual.hallazgos.length})
                  </button>
                )}
              </div>
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-zinc-800">
                {(
                  [
                    ['CRITICA', 'bg-red-500', 'Crítica'],
                    ['ALTA', 'bg-amber-500', 'Alta'],
                    ['MEDIA', 'bg-sky-500', 'Media'],
                    ['BAJA', 'bg-emerald-500', 'Baja'],
                  ] as const
                ).map(([sev, bgClass, label]) => {
                  const count = conteoSeveridad[sev];
                  if (count === 0) return null;
                  const pct = (count / resultadoActual.hallazgos.length) * 100;
                  const active = severidadFiltro === sev;
                  return (
                    <button
                      key={sev}
                      type="button"
                      onClick={() => setSeveridadFiltro(active ? 'TODAS' : sev)}
                      title={`${label}: ${count} hallazgo(s)`}
                      style={{ width: `${pct}%` }}
                      className={`${bgClass} h-full transition-opacity ${
                        severidadFiltro === 'TODAS' || active ? 'opacity-100' : 'opacity-35'
                      }`}
                    />
                  );
                })}
              </div>
              <div className="mt-2 flex flex-wrap gap-3 text-[11px]">
                {(
                  [
                    ['CRITICA', 'bg-red-500', 'Crítica'],
                    ['ALTA', 'bg-amber-500', 'Alta'],
                    ['MEDIA', 'bg-sky-500', 'Media'],
                    ['BAJA', 'bg-emerald-500', 'Baja / Recom.'],
                  ] as const
                ).map(([sev, dotClass, label]) => (
                  <button
                    key={sev}
                    type="button"
                    onClick={() =>
                      setSeveridadFiltro(severidadFiltro === sev ? 'TODAS' : sev)
                    }
                    className={`inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 transition ${
                      severidadFiltro === sev
                        ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span className={`h-2 w-2 rounded-full ${dotClass}`} />
                    {label}: <strong className="font-mono">{conteoSeveridad[sev]}</strong>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Resumen Ejecutivo + Normas Derogadas */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="rounded-xl border radar-card border-[var(--border-subtle)] p-5 lg:col-span-2">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">Resumen Ejecutivo de Auditoría</h3>
              <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                {resultadoActual.auditoria.resumen_ejecutivo}
              </p>
            </div>

            <div className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-[var(--bg-surface)] p-5">
              <h3 className="text-sm font-semibold text-amber-700 dark:text-amber-300">
                Normas Derogadas Detectadas ({resultadoActual.auditoria.normas_derogadas_detectadas.length})
              </h3>
              {resultadoActual.auditoria.normas_derogadas_detectadas.length === 0 ? (
                <p className="mt-2 text-xs text-emerald-700 dark:text-emerald-300">
                  No se detectaron citas a resoluciones derogadas.
                </p>
              ) : (
                <ul className="mt-2.5 space-y-2 text-xs">
                  {resultadoActual.auditoria.normas_derogadas_detectadas.map((nd, idx) => (
                    <li key={idx} className="rounded-lg border border-amber-200 bg-amber-50/70 dark:border-amber-500/20 dark:bg-amber-500/5 p-2.5">
                      <div className="font-semibold text-amber-900 dark:text-amber-200">
                        {nd.norma_citada}{' '}
                        <span className="font-mono text-[10px] text-[var(--text-secondary)]">
                          ({nd.documento_origen} {nd.referencia_pagina})
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                        Reemplazo vigente: <strong>{nd.norma_vigente_reemplazo}</strong>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Tarjetas Expandibles de Hallazgos */}
          <div className="rounded-xl border radar-card border-[var(--border-subtle)] p-5">
            <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Hallazgos Priorizados ({hallazgosFiltrados.length})
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                {(['TODAS', 'CRITICA', 'ALTA', 'MEDIA', 'BAJA'] as const).map((sev) => (
                  <button
                    key={sev}
                    type="button"
                    onClick={() => setSeveridadFiltro(sev)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium ${
                      severidadFiltro === sev
                        ? 'bg-[var(--accent)] text-[var(--accent-on)]'
                        : 'border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {sev}
                  </button>
                ))}
                <select
                  value={cargoFiltro}
                  onChange={(e) => setCargoFiltro(e.target.value as 'TODOS' | CargoResponsable)}
                  className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2.5 py-1 text-[11px] text-[var(--text-primary)]"
                >
                  <option value="TODOS">Todos los cargos</option>
                  {(['DIRECCION', 'UTP', 'INSPECTORIA', 'CONVIVENCIA', 'PIE', 'FINANZAS'] as CargoResponsable[]).map(
                    (c) => (
                      <option key={c} value={c}>
                        {CARGO_LABELS[c]}
                      </option>
                    )
                  )}
                </select>
              </div>
            </div>

            <div className="space-y-3">
              {hallazgosFiltrados.map((h) => {
                const abierto = expandidos[h.id] ?? true;
                const sevClass =
                  h.severidad === 'CRITICA'
                    ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/35 dark:bg-red-500/15 dark:text-red-300'
                    : h.severidad === 'ALTA'
                      ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300'
                      : 'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-500/35 dark:bg-sky-500/15 dark:text-sky-300';

                return (
                  <div
                    key={h.id}
                    className="rounded-lg border radar-surface-2 border-[var(--border-subtle)] p-4"
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandidos((prev) => ({ ...prev, [h.id]: !abierto }))
                        }
                        className="flex flex-wrap items-center gap-2 text-left"
                      >
                        {abierto ? (
                          <ChevronUp className="h-4 w-4 text-[var(--text-secondary)]" />
                        ) : (
                          <ChevronDown className="h-4 w-4 text-[var(--text-secondary)]" />
                        )}
                        <span className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${sevClass}`}>
                          {h.severidad}
                        </span>
                        <span className="font-mono text-xs font-semibold text-[var(--accent-text)]">
                          {h.codigo_hallazgo}
                        </span>
                        <span className="rounded bg-slate-200 dark:bg-zinc-800 px-2 py-0.5 text-[11px] text-[var(--text-secondary)]">
                          {h.documento_origen} · {h.referencia_pagina} · {h.articulo_referencia}
                        </span>
                        <span className="text-[11px] text-[var(--text-secondary)]">
                          {CARGO_LABELS[h.cargo_responsable]}
                        </span>
                      </button>

                      <div className="flex flex-wrap items-center gap-2">
                        {h.norma_relacionada && (
                          <button
                            type="button"
                            onClick={() => onAbrirNorma?.(h.norma_relacionada)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent-text)] transition hover:opacity-85"
                            title="Abrir ficha legal SIE"
                          >
                            <BookOpen className="h-3 w-3" />
                            {h.norma_relacionada}
                          </button>
                        )}
                        {h.utm_max_estimada > 0 && (
                          <span className="font-mono text-xs font-semibold text-red-700 dark:text-red-300">
                            {h.utm_max_estimada} UTM
                          </span>
                        )}
                        <select
                          value={h.estado_resolucion}
                          onChange={(e) =>
                            void cambiarEstadoHallazgo(
                              h.id,
                              e.target.value as EstadoResolucionHallazgo
                            )
                          }
                          className="rounded-md border radar-card border-[var(--border-strong)] px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                        >
                          {ESTADOS_RESOLUCION.map((est) => (
                            <option key={est.valor} value={est.valor}>
                              {est.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {abierto && (
                      <div className="mt-3 space-y-3 border-t border-[var(--border-subtle)] pt-3 text-xs">
                        <p className="leading-relaxed text-[var(--text-primary)]">{h.descripcion}</p>
                        <blockquote className="border-l-2 border-[var(--accent-border)] pl-3 font-mono text-[11px] text-[var(--text-secondary)]">
                          “{h.cita_textual_relevante}”
                        </blockquote>
                        <p className="text-[var(--text-secondary)]">
                          <strong className="text-[var(--accent-text)]">Recomendación:</strong>{' '}
                          {h.recomendacion_accionable}
                        </p>
                        <div className="rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] p-3">
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                            <span className="text-[11px] font-semibold text-[var(--accent-text)]">
                              Cláusula Remedial Propuesta para Consejo Escolar
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                void copiarClausula(h.id, h.clausula_remedial_consejo_escolar)
                              }
                              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--accent-border)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent-text)] hover:bg-[var(--accent-soft)]"
                            >
                              {copiadoId === h.id ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                  Copiada al portapapeles
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" />
                                  Copiar cláusula remedial para Consejo Escolar
                                </>
                              )}
                            </button>
                          </div>
                          <p className="mt-2 text-xs leading-relaxed text-[var(--text-primary)]">
                            {h.clausula_remedial_consejo_escolar}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Tabla Verificadores PME a Elevar */}
          <div className="rounded-xl border radar-card border-[var(--border-subtle)] p-5">
            <h3 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">
              Verificadores PME a Elevar (De Papel N1 → Implementación/Impacto N2/N3)
            </h3>
            {resultadoActual.auditoria.verificadores_pme_a_elevar.length === 0 ? (
              <p className="text-xs text-emerald-700 dark:text-emerald-300">
                No se detectaron verificadores débiles en el PME analizado.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                      <th className="py-2.5 pr-4">Acción / Referencia</th>
                      <th className="py-2.5 pr-4">Verificador Actual (Papel)</th>
                      <th className="py-2.5">Propuesta Nivel 2 / Nivel 3</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {resultadoActual.auditoria.verificadores_pme_a_elevar.map((v, idx) => (
                      <tr key={idx} className="align-top">
                        <td className="py-3 pr-4">
                          <div className="font-medium text-[var(--text-primary)]">{v.accion_o_referencia}</div>
                          <div className="font-mono text-[10px] text-[var(--text-secondary)]">
                            {v.referencia_pagina} · {v.nivel_actual}
                          </div>
                        </td>
                        <td className="py-3 pr-4 text-amber-700 dark:text-amber-300">{v.verificador_actual_papel}</td>
                        <td className="py-3 text-emerald-700 dark:text-emerald-300">{v.propuesta_verificador_n2_n3}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
