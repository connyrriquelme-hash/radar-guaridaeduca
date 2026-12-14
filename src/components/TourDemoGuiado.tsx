import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Command,
  Compass,
  FlaskConical,
  GitBranch,
  GraduationCap,
  X,
} from 'lucide-react';

export const TOUR_STORAGE_KEY = 'radar_tour_completado';

interface PasoTour {
  id: string;
  titulo: string;
  subtitulo: string;
  descripcion: string;
  consejo: string;
  icon: typeof Compass;
  vistaSugerida?: 'tablero' | 'mapa_coherencia' | 'simulacro_sie';
}

const PASOS_TOUR: PasoTour[] = [
  {
    id: 'lente-rol',
    titulo: '1. Lente por Rol Directivo',
    subtitulo: 'Sostenedor · Director · UTP / PIE',
    descripcion:
      'Alterna el lente en la parte superior del Tablero Ejecutivo para reordenar los KPIs y prioridades según el foco de gestión: finanzas/UTM, brechas críticas o concreción pedagógica N0–N3.',
    consejo: 'Tu preferencia de lente se guarda automáticamente en este navegador.',
    icon: GraduationCap,
    vistaSugerida: 'tablero',
  },
  {
    id: 'simulador-whatif',
    titulo: '2. Simulador "What-If" y Planificador de Meta',
    subtitulo: 'Proyección 100% en memoria · Sin tocar D1',
    descripcion:
      'Usa el botón "Simular escenario What-If" y desliza la meta de cumplimiento SIE (80%, 90%, 95%, 100%) para calcular automáticamente el conjunto mínimo de brechas a cerrar y las UTM evitadas.',
    consejo: 'Al imprimir un informe PDF, Radar Inclusivo siempre utiliza los datos reales vigentes.',
    icon: FlaskConical,
    vistaSugerida: 'tablero',
  },
  {
    id: 'paleta-comandos',
    titulo: '3. Paleta de Comandos Global (Ctrl + K)',
    subtitulo: 'Búsqueda instantánea insensible a tildes',
    descripcion:
      'Presiona Ctrl + K (o Cmd + K en Mac) desde cualquier vista para buscar normas SIE (ej. RICE, TEA, D.67), acciones PME o ejecutar acciones rápidas con el teclado.',
    consejo: 'Navega con ↑/↓, confirma con Enter y cierra con Esc.',
    icon: Command,
  },
  {
    id: 'mapa-simulacro',
    titulo: '4. Mapa de Coherencia y Simulacro SIE',
    subtitulo: 'Trazabilidad visual y carpeta de fiscalización',
    descripcion:
      'En Mapa de Coherencia detecta eslabones rotos con conectores SVG interactivos; en Simulacro SIE recorre la lista previa a una visita de Superintendencia con botón Deshacer en vivo.',
    consejo: 'Cada norma abre su ficha legal y repositorio de respaldos R2 con Drag & Drop y vista previa.',
    icon: GitBranch,
    vistaSugerida: 'mapa_coherencia',
  },
];

interface TourDemoGuiadoProps {
  abierto: boolean;
  onCerrar: () => void;
  onNavegarVista?: (vista: 'tablero' | 'mapa_coherencia' | 'simulacro_sie') => void;
}

export function TourDemoGuiado({
  abierto,
  onCerrar,
  onNavegarVista,
}: TourDemoGuiadoProps) {
  const [pasoIdx, setPasoIdx] = useState(0);

  useEffect(() => {
    if (!abierto) return;
    setPasoIdx(0);
  }, [abierto]);

  useEffect(() => {
    if (!abierto) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        marcarYcerrar();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto]);

  if (!abierto) return null;

  const paso = PASOS_TOUR[pasoIdx] ?? PASOS_TOUR[0];
  const Icon = paso.icon;
  const esUltimo = pasoIdx === PASOS_TOUR.length - 1;

  const marcarYcerrar = () => {
    try {
      localStorage.setItem(TOUR_STORAGE_KEY, 'true');
    } catch {
      // ignorar si localStorage no está disponible
    }
    onCerrar();
  };

  const irPaso = (nuevoIdx: number) => {
    setPasoIdx(nuevoIdx);
    const destino = PASOS_TOUR[nuevoIdx]?.vistaSugerida;
    if (destino && onNavegarVista) {
      onNavegarVista(destino);
    }
  };

  return (
    <div
      className="radar-animate-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs print:hidden"
      onClick={marcarYcerrar}
      role="dialog"
      aria-modal="true"
      aria-label="Recorrido rápido de Radar Inclusivo"
    >
      <div
        className="radar-card-elevated radar-animate-modal w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--border-strong)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Barra de progreso superior */}
        <div className="h-1.5 w-full bg-[var(--bg-subtle)]">
          <div
            className="h-full bg-[var(--accent-teal)] transition-all duration-200"
            style={{ width: `${((pasoIdx + 1) / PASOS_TOUR.length) * 100}%` }}
          />
        </div>

        <div className="p-5 sm:p-6">
          {/* Cabecera */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
                style={{
                  backgroundColor: 'var(--accent-teal-soft)',
                  borderColor: 'var(--accent-teal-border)',
                  color: 'var(--accent-teal)',
                }}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <div className="radar-meta-label">
                  Recorrido rápido · Paso {pasoIdx + 1} de {PASOS_TOUR.length}
                </div>
                <h2 className="mt-0.5 text-base font-bold text-[var(--text-primary)]">
                  {paso.titulo}
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={marcarYcerrar}
              aria-label="Cerrar recorrido rápido"
              className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Contenido del paso */}
          <div className="mt-4 space-y-3">
            <span className="radar-badge radar-badge-accent px-2.5 py-0.5 text-[11px]">
              {paso.subtitulo}
            </span>
            <p className="text-xs leading-relaxed text-[var(--text-primary)]">
              {paso.descripcion}
            </p>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-[11px] text-[var(--text-secondary)]">
              <strong className="text-[var(--text-primary)]">Tip:</strong> {paso.consejo}
            </div>
          </div>

          {/* Indicadores de paso + Botones */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
            <div className="flex items-center gap-1.5" aria-hidden="true">
              {PASOS_TOUR.map((p, i) => (
                <span
                  key={p.id}
                  className={`h-2 rounded-full transition-all duration-200 ${
                    i === pasoIdx
                      ? 'w-5 bg-[var(--accent-teal)]'
                      : 'w-2 bg-[var(--border-strong)]'
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center gap-2">
              {pasoIdx > 0 && (
                <button
                  type="button"
                  onClick={() => irPaso(pasoIdx - 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Anterior
                </button>
              )}

              {esUltimo ? (
                <button
                  type="button"
                  onClick={() => {
                    onNavegarVista?.('simulacro_sie');
                    marcarYcerrar();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-teal)] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 dark:text-slate-950"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Finalizar y ver Simulacro
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => irPaso(pasoIdx + 1)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-primary)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-on)] transition hover:opacity-90"
                >
                  Siguiente
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export const ICONO_TOUR = ClipboardList;
