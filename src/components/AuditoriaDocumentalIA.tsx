import { useEffect, useMemo, useState, type DragEvent } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileCheck,
  FileWarning,
  Loader2,
  Printer,
  ShieldCheck,
  Sparkles,
  Trash2,
  UploadCloud,
} from 'lucide-react';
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
import { CARGO_LABELS, formatClp } from './formatters';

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
}

const SLOTS_CARGA: {
  tipo: TipoDocumentoAuditoria;
  titulo: string;
  subtitulo: string;
}[] = [
  {
    tipo: 'PEI',
    titulo: 'Proyecto Educativo (PEI)',
    subtitulo: 'Sellos, Misión, Visión y Enfoque Inclusivo',
  },
  {
    tipo: 'RICE',
    titulo: 'Reglamento Interno (RICE)',
    subtitulo: 'Circ. 482/860 · Ley 21.809 · Ley 21.801 · Circ. 586',
  },
  {
    tipo: 'REGLAMENTO_EVALUACION_D67',
    titulo: 'Reglamento Evaluación (D.67)',
    subtitulo: 'Evaluación formativa, eximición y repitencia',
  },
  {
    tipo: 'PME_PDF',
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

export function AuditoriaDocumentalIA({
  perfil,
  motorIaInfo,
  resultadoActual,
  onResultadoCambio,
  onExportarPdf,
  onRequiereLogin,
}: AuditoriaDocumentalIAProps) {
  const [docs, setDocs] = useState<Partial<Record<TipoDocumentoAuditoria, DocumentoProcesadoCliente>>>({});
  const [procesandoSlot, setProcesandoSlot] = useState<TipoDocumentoAuditoria | null>(null);
  const [ejecutandoIa, setEjecutandoIa] = useState(false);
  const [errorApi, setErrorApi] = useState<{ mensaje: string; instrucciones?: string } | null>(null);
  const [severidadFiltro, setSeveridadFiltro] = useState<'TODAS' | 'CRITICA' | 'ALTA' | 'MEDIA' | 'BAJA'>('TODAS');
  const [cargoFiltro, setCargoFiltro] = useState<'TODOS' | CargoResponsable>('TODOS');
  const [expandidos, setExpandidos] = useState<Record<string, boolean>>({});
  const [copiadoId, setCopiadoId] = useState<string | null>(null);
  const [historialCount, setHistorialCount] = useState<number>(0);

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
      <div className="rounded-xl border border-[#b57edc]/35 bg-gradient-to-r from-[#b57edc]/15 via-[#14161D] to-[#14161D] p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="rounded-lg bg-[#b57edc]/20 p-2.5 text-[#d3aef0]">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-zinc-100">
                  Auditor Documental Cruzado con IA (Structured Outputs)
                </h2>
                <span className="rounded-full border border-[#b57edc]/40 bg-[#b57edc]/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#e2c6f7]">
                  Motor IA:{' '}
                  {motorIaInfo?.modelo
                    ? motorIaInfo.modelo
                    : motorIaInfo?.proveedor === 'groq'
                      ? 'Groq'
                      : motorIaInfo?.proveedor === 'gemini'
                        ? 'Gemini'
                        : 'Sin configurar'}
                </span>
                <span className="rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                  Ley 21.719 PII Scrubber Activo
                </span>
                {historialCount > 0 && (
                  <span className="rounded-full border border-[#232634] bg-[#0F1117] px-2.5 py-0.5 text-[10px] text-zinc-400">
                    {historialCount} auditoría(s) en D1
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-zinc-300">
                Extrae PDFs página por página en tu navegador (<code className="text-[#d3aef0]">pdfjs-dist</code>), calcula SHA-256 y anonimiza RUTs, correos y teléfonos antes de auditar coherencia PEI · RICE · D.67 · PME.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void cargarSetDePrueba()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#b57edc]/50 bg-[#b57edc]/15 px-3 py-2 text-xs font-semibold text-[#e2c6f7] transition hover:bg-[#b57edc]/25"
            >
              <FileWarning className="h-4 w-4" />
              Cargar set de documentos de prueba con fallas reales
            </button>
            <button
              type="button"
              onClick={onExportarPdf}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2C3042] bg-[#14161D] px-3 py-2 text-xs font-semibold text-zinc-200 transition hover:border-[#b57edc]/60"
            >
              <Printer className="h-4 w-4 text-[#b57edc]" />
              Exportar Informe Ejecutivo (PDF)
            </button>
          </div>
        </div>
      </div>

      {/* Slots Drag-and-Drop de Carga */}
      <div className="rounded-xl border border-[#232634] bg-[#14161D] p-5">
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">
              1. Carga de Documentos Institucionales ({listaDocs.length}/4 cargados)
            </h3>
            <p className="text-xs text-zinc-400">
              Arrastra archivos <code>.pdf</code>, <code>.txt</code> o <code>.md</code> o usa el set de prueba con fallas reales
            </p>
          </div>
          {totalPiiAnonimizado > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300">
              <ShieldCheck className="h-4 w-4" />
              {totalPiiAnonimizado} dato(s) personal(es) anonimizado(s) en cliente
            </span>
          )}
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
                    ? 'border-emerald-500/40 bg-emerald-500/5'
                    : 'border-dashed border-[#34384E] bg-[#0F1117] hover:border-[#b57edc]/60'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="rounded bg-zinc-800 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#d3aef0]">
                      {slot.tipo}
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
                        className="text-zinc-500 hover:text-red-400"
                        title="Quitar documento"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <h4 className="mt-2 text-sm font-medium text-zinc-100">{slot.titulo}</h4>
                  <p className="mt-0.5 text-[11px] text-zinc-400">{slot.subtitulo}</p>
                </div>

                {cargado ? (
                  <div className="mt-3 space-y-1.5 border-t border-emerald-500/20 pt-3 text-[11px]">
                    <div className="flex items-center gap-1.5 font-medium text-emerald-300 truncate">
                      <FileCheck className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{cargado.nombre_archivo}</span>
                    </div>
                    <div className="flex items-center justify-between font-mono text-[10px] text-zinc-400">
                      <span>{cargado.total_paginas} pág(s)</span>
                      <span>SHA: {cargado.sha256_archivo.slice(0, 10)}…</span>
                    </div>
                    <div className="text-[10px] text-emerald-300/90">
                      PII anonimizado: {cargado.pii_anonimizado_count} (RUT: {cargado.estadisticas_pii.ruts}, Email: {cargado.estadisticas_pii.emails}, Tel: {cargado.estadisticas_pii.telefonos})
                    </div>
                  </div>
                ) : (
                  <label className="mt-4 flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#262938] bg-[#14161D] px-3 py-2 text-xs font-medium text-zinc-300 transition hover:border-[#b57edc]/50">
                    {cargando ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#b57edc]" />
                        Extrayendo páginas...
                      </>
                    ) : (
                      <>
                        <UploadCloud className="h-3.5 w-3.5 text-[#b57edc]" />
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

        {/* Botón de Ejecución Gemini */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#232634] pt-4">
          <div className="text-xs text-zinc-400">
            Auditará para <strong className="text-zinc-200">{perfil.nombre}</strong> ({perfil.dependencia})
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={cargarEjemploResultadoLocal}
              className="rounded-lg border border-[#262938] bg-[#0F1117] px-3 py-2 text-xs font-medium text-zinc-300 hover:border-zinc-500"
            >
              Ver ejemplo de salida IA
            </button>
            <button
              type="button"
              disabled={listaDocs.length === 0 || ejecutandoIa}
              onClick={() => void ejecutarAuditoriaConGemini()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#b57edc] px-4 py-2 text-xs font-semibold text-[#0A0A0C] transition hover:bg-[#c695e9] disabled:cursor-not-allowed disabled:opacity-40"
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

        {errorApi && (
          <div className="mt-4 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div>
                <p className="font-semibold">{errorApi.mensaje}</p>
                {errorApi.instrucciones && (
                  <p className="mt-1 text-amber-200/80">{errorApi.instrucciones}</p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Panel de Resultados de Auditoría IA */}
      {resultadoActual && (
        <div className="space-y-6">
          {/* 3 Gauges / Scores + Badge Exposición SIE */}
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
              <div key={g.label} className="rounded-xl border border-[#232634] bg-[#14161D] p-5">
                <span className="text-xs font-medium text-zinc-400">{g.label}</span>
                <div className="mt-2 flex items-baseline gap-2">
                  <span
                    className={`font-mono text-3xl font-bold ${
                      g.valor >= 80
                        ? 'text-emerald-300'
                        : g.valor >= 60
                          ? 'text-amber-300'
                          : 'text-red-300'
                    }`}
                  >
                    {g.valor}%
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className={`h-full rounded-full ${
                      g.valor >= 80
                        ? 'bg-emerald-400'
                        : g.valor >= 60
                          ? 'bg-amber-400'
                          : 'bg-red-400'
                    }`}
                    style={{ width: `${Math.min(100, Math.max(0, g.valor))}%` }}
                  />
                </div>
                <p className="mt-2 text-[11px] text-zinc-500">{g.desc}</p>
              </div>
            ))}

            <div className="rounded-xl border border-red-500/30 bg-[#14161D] p-5">
              <div className="flex items-center justify-between text-xs font-medium text-red-300">
                <span>Exposición SIE Detectada</span>
                {resultadoActual.persistido_en_d1 && (
                  <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-300">
                    Guardado D1
                  </span>
                )}
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-red-300">
                {resultadoActual.exposicion_utm_max.toLocaleString('es-CL')} UTM
              </div>
              <div className="mt-1 font-mono text-xs text-zinc-200">
                {formatClp(resultadoActual.exposicion_clp_max)} máx.
              </div>
              <p className="mt-2 text-[11px] text-zinc-500">
                {resultadoActual.es_ejemplo_local
                  ? 'Vista de ejemplo estructurado (ejecuta con IA para auditoría real)'
                  : `ID: ${resultadoActual.auditoria_id}${resultadoActual.modelo_ia ? ` · ${resultadoActual.modelo_ia}` : ''}`}
              </p>
            </div>
          </div>

          {/* Resumen Ejecutivo + Normas Derogadas */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="rounded-xl border border-[#232634] bg-[#14161D] p-5 lg:col-span-2">
              <h3 className="text-sm font-semibold text-zinc-100">Resumen Ejecutivo de Auditoría</h3>
              <p className="mt-2 text-xs leading-relaxed text-zinc-300">
                {resultadoActual.auditoria.resumen_ejecutivo}
              </p>
            </div>

            <div className="rounded-xl border border-amber-500/30 bg-[#14161D] p-5">
              <h3 className="text-sm font-semibold text-amber-300">
                Normas Derogadas Detectadas ({resultadoActual.auditoria.normas_derogadas_detectadas.length})
              </h3>
              {resultadoActual.auditoria.normas_derogadas_detectadas.length === 0 ? (
                <p className="mt-2 text-xs text-emerald-300">
                  No se detectaron citas a resoluciones derogadas.
                </p>
              ) : (
                <ul className="mt-2.5 space-y-2 text-xs">
                  {resultadoActual.auditoria.normas_derogadas_detectadas.map((nd, idx) => (
                    <li key={idx} className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-2.5">
                      <div className="font-semibold text-amber-200">
                        {nd.norma_citada}{' '}
                        <span className="font-mono text-[10px] text-zinc-400">
                          ({nd.documento_origen} {nd.referencia_pagina})
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-zinc-300">
                        Reemplazo vigente: <strong>{nd.norma_vigente_reemplazo}</strong>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Tarjetas Expandibles de Hallazgos */}
          <div className="rounded-xl border border-[#232634] bg-[#14161D] p-5">
            <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <h3 className="text-sm font-semibold text-zinc-100">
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
                        ? 'bg-[#b57edc] text-[#0A0A0C]'
                        : 'border border-[#262938] bg-[#0F1117] text-zinc-400'
                    }`}
                  >
                    {sev}
                  </button>
                ))}
                <select
                  value={cargoFiltro}
                  onChange={(e) => setCargoFiltro(e.target.value as 'TODOS' | CargoResponsable)}
                  className="rounded-md border border-[#262938] bg-[#0F1117] px-2.5 py-1 text-[11px] text-zinc-200"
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
                    ? 'border-red-500/35 bg-red-500/15 text-red-300'
                    : h.severidad === 'ALTA'
                      ? 'border-amber-500/35 bg-amber-500/15 text-amber-300'
                      : 'border-sky-500/35 bg-sky-500/15 text-sky-300';

                return (
                  <div
                    key={h.id}
                    className="rounded-lg border border-[#232634] bg-[#0F1117] p-4"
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
                          <ChevronUp className="h-4 w-4 text-zinc-400" />
                        ) : (
                          <ChevronDown className="h-4 w-4 text-zinc-400" />
                        )}
                        <span className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${sevClass}`}>
                          {h.severidad}
                        </span>
                        <span className="font-mono text-xs font-semibold text-[#d3aef0]">
                          {h.codigo_hallazgo}
                        </span>
                        <span className="rounded bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-300">
                          {h.documento_origen} · {h.referencia_pagina} · {h.articulo_referencia}
                        </span>
                        <span className="text-[11px] text-zinc-400">
                          {CARGO_LABELS[h.cargo_responsable]}
                        </span>
                      </button>

                      <div className="flex items-center gap-2">
                        {h.utm_max_estimada > 0 && (
                          <span className="font-mono text-xs font-semibold text-red-300">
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
                          className="rounded-md border border-[#2C3042] bg-[#14161D] px-2 py-1 text-[11px] font-medium text-zinc-200 focus:border-[#b57edc] focus:outline-none"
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
                      <div className="mt-3 space-y-3 border-t border-[#1E212E] pt-3 text-xs">
                        <p className="leading-relaxed text-zinc-200">{h.descripcion}</p>
                        <blockquote className="border-l-2 border-[#b57edc]/50 pl-3 font-mono text-[11px] text-zinc-400">
                          “{h.cita_textual_relevante}”
                        </blockquote>
                        <p className="text-zinc-300">
                          <strong className="text-[#d3aef0]">Recomendación:</strong>{' '}
                          {h.recomendacion_accionable}
                        </p>
                        <div className="rounded-lg border border-[#b57edc]/25 bg-[#b57edc]/5 p-3">
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                            <span className="text-[11px] font-semibold text-[#d3aef0]">
                              Cláusula Remedial Propuesta para Consejo Escolar
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                void copiarClausula(h.id, h.clausula_remedial_consejo_escolar)
                              }
                              className="inline-flex items-center gap-1.5 rounded-md border border-[#b57edc]/40 bg-[#14161D] px-2.5 py-1 text-[11px] font-medium text-[#e2c6f7] hover:bg-[#b57edc]/20"
                            >
                              {copiadoId === h.id ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-emerald-400" />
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
                          <p className="mt-2 text-xs leading-relaxed text-zinc-200">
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
          <div className="rounded-xl border border-[#232634] bg-[#14161D] p-5">
            <h3 className="mb-3 text-sm font-semibold text-zinc-100">
              Verificadores PME a Elevar (De Papel N1 → Implementación/Impacto N2/N3)
            </h3>
            {resultadoActual.auditoria.verificadores_pme_a_elevar.length === 0 ? (
              <p className="text-xs text-emerald-300">
                No se detectaron verificadores débiles en el PME analizado.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#232634] text-[11px] uppercase tracking-wider text-zinc-500">
                      <th className="py-2.5 pr-4">Acción / Referencia</th>
                      <th className="py-2.5 pr-4">Verificador Actual (Papel)</th>
                      <th className="py-2.5">Propuesta Nivel 2 / Nivel 3</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E212E]">
                    {resultadoActual.auditoria.verificadores_pme_a_elevar.map((v, idx) => (
                      <tr key={idx} className="align-top">
                        <td className="py-3 pr-4">
                          <div className="font-medium text-zinc-100">{v.accion_o_referencia}</div>
                          <div className="font-mono text-[10px] text-zinc-500">
                            {v.referencia_pagina} · {v.nivel_actual}
                          </div>
                        </td>
                        <td className="py-3 pr-4 text-amber-300">{v.verificador_actual_papel}</td>
                        <td className="py-3 text-emerald-300">{v.propuesta_verificador_n2_n3}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
