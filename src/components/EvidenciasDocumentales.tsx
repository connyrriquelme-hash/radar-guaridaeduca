import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react';
import {
  Download,
  Eye,
  FileImage,
  FileText,
  Loader2,
  Lock,
  Paperclip,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { NotificarFn } from './ToastContainer';
import { RadarEmptyState, RadarSkeleton } from './ui/EstadosVisuales';
import { IlustracionCarpetaEscudo } from './ui/IlustracionesEducativas';

export interface EvidenciaDocumentalItem {
  id: string;
  establecimiento_id: string;
  entidad_tipo: 'NORMA' | 'PME';
  entidad_id: string;
  nombre_archivo: string;
  content_type: string;
  tamano_bytes: number;
  r2_key: string;
  subido_por_email: string | null;
  creado_en: string;
}

interface EvidenciasDocumentalesProps {
  establecimientoId: string;
  entidadTipo: 'NORMA' | 'PME';
  entidadId: string;
  autenticado: boolean;
  tituloSeccion?: string;
  onNotificar?: NotificarFn;
}

const MAX_BYTES_CLIENTE = 10 * 1024 * 1024; // 10 MB
const MIMES_PERMITIDOS = new Set(['application/pdf', 'image/png', 'image/jpeg', 'image/jpg']);
const EXTENSIONES_PERMITIDAS = ['.pdf', '.png', '.jpg', '.jpeg'];
const RETARDO_ELIMINACION_MS = 5000;

function formatearTamano(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function EvidenciasDocumentales({
  establecimientoId,
  entidadTipo,
  entidadId,
  autenticado,
  tituloSeccion = 'Medios de Verificación / Respaldos R2',
  onNotificar,
}: EvidenciasDocumentalesProps) {
  const [evidencias, setEvidencias] = useState<EvidenciaDocumentalItem[]>([]);
  const [cargando, setCargando] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const [arrastrando, setArrastrando] = useState(false);
  const [confirmarEliminarId, setConfirmarEliminarId] = useState<string | null>(null);
  const [ocultosPendientes, setOcultosPendientes] = useState<Set<string>>(() => new Set());
  const [error, setError] = useState<string | null>(null);

  // Estado del Modal de Vista Previa
  const [previewItem, setPreviewItem] = useState<EvidenciaDocumentalItem | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [cargandoPreview, setCargandoPreview] = useState(false);
  const [errorPreview, setErrorPreview] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const timersEliminacionRef = useRef<Map<string, number>>(new Map());

  // Limpiar temporizadores pendientes y ObjectURL al desmontar
  useEffect(() => {
    const timers = timersEliminacionRef.current;
    return () => {
      for (const timerId of timers.values()) {
        window.clearTimeout(timerId);
      }
      timers.clear();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  // Cerrar modal de vista previa con Escape
  useEffect(() => {
    if (!previewItem) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setPreviewItem(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewItem]);

  const cargarEvidencias = useCallback(async () => {
    if (!autenticado || !establecimientoId || !entidadId) return;
    setCargando(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        establecimiento_id: establecimientoId,
        entidad_tipo: entidadTipo,
        entidad_id: entidadId,
      });
      const res = await fetch(`/api/evidencias?${qs.toString()}`);
      const json = (await res.json()) as {
        ok?: boolean;
        evidencias?: EvidenciaDocumentalItem[];
        error?: string;
      };
      if (!res.ok) {
        setError(json.error ?? 'No se pudieron cargar los respaldos documentales.');
        return;
      }
      setEvidencias(json.evidencias ?? []);
    } catch {
      setError('Error de red al consultar el repositorio de evidencias.');
    } finally {
      setCargando(false);
    }
  }, [autenticado, establecimientoId, entidadTipo, entidadId]);

  useEffect(() => {
    if (!autenticado) {
      setEvidencias([]);
      setError(null);
      return;
    }
    void cargarEvidencias();
  }, [autenticado, cargarEvidencias]);

  const subirArchivo = async (file: File) => {
    setError(null);

    const lowerName = file.name.toLowerCase();
    const extOk = EXTENSIONES_PERMITIDAS.some((ext) => lowerName.endsWith(ext));
    const mimeOk = !file.type || MIMES_PERMITIDOS.has(file.type.toLowerCase());

    if (!extOk || !mimeOk) {
      setError('Formato no permitido. Solo se aceptan archivos PDF, PNG o JPG/JPEG.');
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    if (file.size <= 0 || file.size > MAX_BYTES_CLIENTE) {
      setError('El archivo debe pesar entre 1 byte y 10 MB como máximo.');
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    setSubiendo(true);
    try {
      const formData = new FormData();
      formData.append('archivo', file);
      formData.append('establecimiento_id', establecimientoId);
      formData.append('entidad_tipo', entidadTipo);
      formData.append('entidad_id', entidadId);

      const res = await fetch('/api/evidencias', {
        method: 'POST',
        body: formData,
      });
      const json = (await res.json()) as {
        ok?: boolean;
        evidencia?: EvidenciaDocumentalItem;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setError(json.error ?? 'No se pudo subir el respaldo documental.');
        return;
      }

      onNotificar?.(`Respaldo "${file.name}" subido a R2 correctamente`, 'success');
      await cargarEvidencias();
    } catch {
      setError('Error de red al subir el respaldo documental.');
    } finally {
      setSubiendo(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const manejarSeleccionArchivo = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await subirArchivo(file);
  };

  const manejarDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!subiendo) setArrastrando(true);
  };

  const manejarDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setArrastrando(false);
  };

  const manejarDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setArrastrando(false);
    if (subiendo) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void subirArchivo(file);
    }
  };

  const abrirVistaPrevia = async (ev: EvidenciaDocumentalItem) => {
    setPreviewItem(ev);
    setErrorPreview(null);
    setCargandoPreview(true);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }

    try {
      const res = await fetch(`/api/evidencias/${encodeURIComponent(ev.id)}/descargar?inline=1`);
      if (!res.ok) {
        setErrorPreview('No se pudo cargar la vista previa del respaldo documental.');
        return;
      }
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      setPreviewUrl(objUrl);
    } catch {
      setErrorPreview('Error de red al obtener la vista previa.');
    } finally {
      setCargandoPreview(false);
    }
  };

  const cerrarVistaPrevia = () => {
    setPreviewItem(null);
    setErrorPreview(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
  };

  const programarEliminacionConDeshacer = (ev: EvidenciaDocumentalItem) => {
    setConfirmarEliminarId(null);
    setError(null);

    // Ocultar inmediatamente en UI (borrado diferido 5 s)
    setOcultosPendientes((prev) => {
      const next = new Set(prev);
      next.add(ev.id);
      return next;
    });

    const timerId = window.setTimeout(async () => {
      timersEliminacionRef.current.delete(ev.id);
      try {
        const res = await fetch(`/api/evidencias/${encodeURIComponent(ev.id)}`, {
          method: 'DELETE',
        });
        const json = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok || !json.ok) {
          // Restaurar en UI si falló DELETE en backend
          setOcultosPendientes((prev) => {
            const next = new Set(prev);
            next.delete(ev.id);
            return next;
          });
          setError(json.error ?? 'No se pudo eliminar el respaldo documental.');
          return;
        }
        setEvidencias((prev) => prev.filter((item) => item.id !== ev.id));
        setOcultosPendientes((prev) => {
          const next = new Set(prev);
          next.delete(ev.id);
          return next;
        });
      } catch {
        setOcultosPendientes((prev) => {
          const next = new Set(prev);
          next.delete(ev.id);
          return next;
        });
        setError('Error de red al eliminar el respaldo documental.');
      }
    }, RETARDO_ELIMINACION_MS);

    timersEliminacionRef.current.set(ev.id, timerId);

    onNotificar?.(
      `Evidencia "${ev.nombre_archivo}" programada para eliminar`,
      'info',
      {
        duracionMs: RETARDO_ELIMINACION_MS,
        accion: {
          label: 'Deshacer',
          onClick: () => {
            const pending = timersEliminacionRef.current.get(ev.id);
            if (pending !== undefined) {
              window.clearTimeout(pending);
              timersEliminacionRef.current.delete(ev.id);
            }
            setOcultosPendientes((prev) => {
              const next = new Set(prev);
              next.delete(ev.id);
              return next;
            });
          },
        },
      }
    );
  };

  const evidenciasVisibles = evidencias.filter((ev) => !ocultosPendientes.has(ev.id));

  return (
    <div
      className="radar-surface-2 rounded-xl border border-[var(--border-subtle)] p-4"
      data-evidencias-r2="true"
      data-drag-drop-ready="true"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
          <Paperclip className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
          <span>{tituloSeccion}</span>
          {autenticado && (
            <span className="radar-badge radar-badge-accent px-1.5 py-0.5 font-mono text-[10px]">
              {evidenciasVisibles.length}
            </span>
          )}
        </div>
      </div>

      {/* Modo Demo: sin peticiones a /api/evidencias */}
      {!autenticado ? (
        <div
          className="mt-3 flex items-start gap-2.5 rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 text-xs text-[var(--text-secondary)]"
          data-evidencias-demo-lock="true"
        >
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
          <p className="leading-relaxed">
            El repositorio de respaldos documentales en Cloudflare R2 (arrastrar y soltar PDF, PNG o JPG hasta 10 MB con vista previa) requiere iniciar sesión en{' '}
            <strong className="text-[var(--text-primary)]">Acceso Directivo</strong>.
          </p>
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          {/* Zona Drag & Drop interactiva (oculta al imprimir) */}
          <div
            data-dropzone="r2-evidencias"
            onDragOver={manejarDragOver}
            onDragLeave={manejarDragLeave}
            onDrop={manejarDrop}
            onClick={() => !subiendo && inputRef.current?.click()}
            role="button"
            tabIndex={0}
            aria-label="Arrastra y suelta un PDF o imagen aquí, o haz clic para seleccionar"
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && !subiendo) {
                e.preventDefault();
                inputRef.current?.click();
              }
            }}
            className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-4 text-center transition-colors duration-150 print:hidden ${
              arrastrando
                ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                : 'border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent-primary)]'
            } ${subiendo ? 'pointer-events-none opacity-60' : ''}`}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg"
              onChange={(e) => void manejarSeleccionArchivo(e)}
              className="hidden"
              id={`upload-r2-${entidadTipo}-${entidadId}`}
            />
            {subiendo ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin text-[var(--accent-primary)]" />
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  Subiendo respaldo a Cloudflare R2...
                </span>
              </>
            ) : (
              <>
                <Upload className="h-5 w-5 text-[var(--accent-primary)]" />
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  {arrastrando
                    ? 'Suelta el archivo para adjuntarlo'
                    : 'Arrastra y suelta un PDF o imagen aquí, o haz clic para explorar'}
                </span>
                <span className="text-[11px] text-[var(--text-secondary)]">
                  Formatos permitidos: PDF, PNG, JPG/JPEG · Máximo 10 MB
                </span>
              </>
            )}
          </div>

          {error && (
            <div
              className="rounded-lg border px-3 py-2 text-xs"
              style={{
                backgroundColor: 'var(--status-critical-bg)',
                borderColor: 'var(--status-critical-border)',
                color: 'var(--status-critical)',
              }}
            >
              {error}
            </div>
          )}

          {cargando ? (
            <RadarSkeleton variant="table" rows={2} label="Cargando respaldos documentales..." />
          ) : evidenciasVisibles.length === 0 ? (
            <RadarEmptyState
              icono={<IlustracionCarpetaEscudo className="h-14 w-14" />}
              titulo="Sin respaldos adjuntos"
              descripcion="Arrastra o selecciona actas, resoluciones o medios de verificación en PDF, PNG o JPG (máximo 10 MB) para respaldar este ítem ante fiscalización SIE."
            />
          ) : (
            <ul className="space-y-2">
              {evidenciasVisibles.map((ev) => {
                const esPdf = ev.content_type === 'application/pdf';
                const confirmando = confirmarEliminarId === ev.id;
                return (
                  <li
                    key={ev.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 text-xs transition-colors duration-150 hover:bg-[var(--bg-hover)]"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]">
                        {esPdf ? (
                          <FileText className="h-3.5 w-3.5" />
                        ) : (
                          <FileImage className="h-3.5 w-3.5" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div
                          className="truncate font-medium text-[var(--text-primary)]"
                          title={ev.nombre_archivo}
                        >
                          {ev.nombre_archivo}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10px] tabular-nums text-[var(--text-secondary)]">
                          <span>{formatearTamano(ev.tamano_bytes)}</span>
                          <span>•</span>
                          <span>{ev.creado_en?.slice(0, 16) ?? 'Reciente'}</span>
                          {ev.subido_por_email && (
                            <>
                              <span>•</span>
                              <span className="truncate">{ev.subido_por_email}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5 print:hidden">
                      <button
                        type="button"
                        onClick={() => void abrirVistaPrevia(ev)}
                        title={`Vista previa de ${ev.nombre_archivo}`}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-text)] transition hover:opacity-90"
                      >
                        <Eye className="h-3 w-3" />
                        Vista previa
                      </button>

                      <a
                        href={`/api/evidencias/${encodeURIComponent(ev.id)}/descargar`}
                        download={ev.nombre_archivo}
                        title={`Descargar ${ev.nombre_archivo}`}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-primary)] hover:text-[var(--accent-text)]"
                      >
                        <Download className="h-3 w-3" />
                        Descargar
                      </a>

                      {confirmando ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => programarEliminacionConDeshacer(ev)}
                            className="rounded-md px-2 py-1 text-[11px] font-semibold transition"
                            style={{
                              backgroundColor: 'var(--status-critical)',
                              color: '#ffffff',
                            }}
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmarEliminarId(null)}
                            className="rounded-md border border-[var(--border-subtle)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmarEliminarId(ev.id)}
                          aria-label={`Eliminar ${ev.nombre_archivo}`}
                          title="Eliminar respaldo"
                          className="inline-flex items-center justify-center rounded-md border border-[var(--border-subtle)] p-1.5 text-[var(--text-secondary)] transition hover:border-[var(--status-critical-border)] hover:text-[var(--status-critical)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* Modal de Vista Previa Inline (PDF / Imagen) */}
      {previewItem && (
        <div
          className="radar-animate-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs print:hidden"
          onClick={cerrarVistaPrevia}
          role="dialog"
          aria-modal="true"
          aria-label={`Vista previa de ${previewItem.nombre_archivo}`}
        >
          <div
            className="radar-card-elevated radar-animate-modal flex h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-4 py-3">
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-[var(--text-primary)]">
                  {previewItem.nombre_archivo}
                </div>
                <div className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                  {previewItem.content_type} · {formatearTamano(previewItem.tamano_bytes)}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <a
                  href={`/api/evidencias/${encodeURIComponent(previewItem.id)}/descargar`}
                  download={previewItem.nombre_archivo}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-on)] transition hover:opacity-90"
                >
                  <Download className="h-3.5 w-3.5" />
                  Descargar
                </a>
                <button
                  type="button"
                  onClick={cerrarVistaPrevia}
                  aria-label="Cerrar vista previa"
                  className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex flex-1 items-center justify-center overflow-auto bg-[var(--bg-canvas)] p-4">
              {cargandoPreview ? (
                <div className="flex flex-col items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-primary)]" />
                  <span>Cargando vista previa segura desde R2...</span>
                </div>
              ) : errorPreview ? (
                <div className="rounded-xl border border-[var(--status-critical-border)] bg-[var(--status-critical-bg)] px-4 py-3 text-xs text-[var(--status-critical)]">
                  {errorPreview}
                </div>
              ) : previewUrl ? (
                previewItem.content_type === 'application/pdf' ? (
                  <iframe
                    src={previewUrl}
                    title={`Vista previa PDF: ${previewItem.nombre_archivo}`}
                    className="h-full w-full rounded-lg border border-[var(--border-subtle)] bg-white"
                  />
                ) : (
                  <img
                    src={previewUrl}
                    alt={previewItem.nombre_archivo}
                    className="max-h-full max-w-full rounded-lg object-contain shadow-md"
                  />
                )
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
