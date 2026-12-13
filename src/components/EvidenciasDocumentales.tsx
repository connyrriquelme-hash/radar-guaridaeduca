import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  Download,
  FileImage,
  FileText,
  Loader2,
  Lock,
  Paperclip,
  Trash2,
  Upload,
} from 'lucide-react';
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
  onNotificar?: (mensaje: string, tipo?: 'success' | 'info') => void;
}

const MAX_BYTES_CLIENTE = 10 * 1024 * 1024; // 10 MB
const MIMES_PERMITIDOS = new Set(['application/pdf', 'image/png', 'image/jpeg', 'image/jpg']);
const EXTENSIONES_PERMITIDAS = ['.pdf', '.png', '.jpg', '.jpeg'];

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
  const [eliminandoId, setEliminandoId] = useState<string | null>(null);
  const [confirmarEliminarId, setConfirmarEliminarId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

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

  const manejarSeleccionArchivo = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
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

  const eliminarEvidencia = async (ev: EvidenciaDocumentalItem) => {
    setEliminandoId(ev.id);
    setError(null);
    try {
      const res = await fetch(`/api/evidencias/${encodeURIComponent(ev.id)}`, {
        method: 'DELETE',
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setError(json.error ?? 'No se pudo eliminar el respaldo documental.');
        return;
      }
      setConfirmarEliminarId(null);
      setEvidencias((prev) => prev.filter((item) => item.id !== ev.id));
      onNotificar?.(`Respaldo "${ev.nombre_archivo}" eliminado de R2`, 'info');
    } catch {
      setError('Error de red al eliminar el respaldo documental.');
    } finally {
      setEliminandoId(null);
    }
  };

  return (
    <div className="radar-surface-2 rounded-xl border border-[var(--border-subtle)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
          <Paperclip className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
          <span>{tituloSeccion}</span>
          {autenticado && (
            <span className="radar-badge radar-badge-accent px-1.5 py-0.5 font-mono text-[10px]">
              {evidencias.length}
            </span>
          )}
        </div>

        {autenticado && (
          <div className="print:hidden">
            <input
              ref={inputRef}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg"
              onChange={(e) => void manejarSeleccionArchivo(e)}
              className="hidden"
              id={`upload-r2-${entidadTipo}-${entidadId}`}
            />
            <label
              htmlFor={`upload-r2-${entidadTipo}-${entidadId}`}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3 py-1.5 text-[11px] font-semibold text-[var(--accent-on)] transition duration-150 hover:bg-[var(--accent-primary-hover)] active:scale-[0.99] ${
                subiendo ? 'pointer-events-none opacity-60' : ''
              }`}
            >
              {subiendo ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Subiendo...
                </>
              ) : (
                <>
                  <Upload className="h-3.5 w-3.5" />
                  Adjuntar PDF/Img
                </>
              )}
            </label>
          </div>
        )}
      </div>

      {/* Modo Demo: sin peticiones a /api/evidencias */}
      {!autenticado ? (
        <div className="mt-3 flex items-start gap-2.5 rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 text-xs text-[var(--text-secondary)]">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
          <p className="leading-relaxed">
            El repositorio de respaldos documentales en Cloudflare R2 (PDF, PNG o JPG hasta 10 MB) requiere iniciar sesión en{' '}
            <strong className="text-[var(--text-primary)]">Acceso Directivo</strong>.
          </p>
        </div>
      ) : (
        <div className="mt-3 space-y-2.5">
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
          ) : evidencias.length === 0 ? (
            <RadarEmptyState
              icono={<IlustracionCarpetaEscudo className="h-14 w-14" />}
              titulo="Sin respaldos adjuntos"
              descripcion="Adjunta actas, resoluciones o medios de verificación en PDF, PNG o JPG (máximo 10 MB) para respaldar este ítem ante fiscalización SIE."
            />
          ) : (
            <ul className="space-y-2">
              {evidencias.map((ev) => {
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
                            disabled={eliminandoId === ev.id}
                            onClick={() => void eliminarEvidencia(ev)}
                            className="rounded-md px-2 py-1 text-[11px] font-semibold transition disabled:opacity-50"
                            style={{
                              backgroundColor: 'var(--status-critical)',
                              color: '#ffffff',
                            }}
                          >
                            {eliminandoId === ev.id ? '...' : 'Confirmar'}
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
    </div>
  );
}
