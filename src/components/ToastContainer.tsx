import { CheckCircle2, Info, RotateCcw, X } from 'lucide-react';

export interface ToastAccion {
  label: string;
  onClick: () => void;
}

export interface ToastItem {
  id: string;
  mensaje: string;
  tipo: 'success' | 'info';
  accion?: ToastAccion;
}

export type NotificarFn = (
  mensaje: string,
  tipo?: 'success' | 'info',
  opciones?: { accion?: ToastAccion; duracionMs?: number }
) => void;

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed bottom-4 right-4 z-50 flex max-w-md flex-col gap-2 print:hidden"
      aria-live="polite"
      aria-relevant="additions text"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className="radar-card pointer-events-auto flex items-center gap-2.5 rounded-xl border border-[var(--border-strong)] px-3.5 py-2.5 text-xs shadow-lg transition-all duration-200"
        >
          {t.tipo === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--status-ok)]" aria-hidden="true" />
          ) : (
            <Info className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
          )}
          <span className="flex-1 font-medium text-[var(--text-primary)]">{t.mensaje}</span>
          {t.accion && (
            <button
              type="button"
              onClick={() => {
                t.accion?.onClick();
                onDismiss(t.id);
              }}
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-text)] transition hover:opacity-90 active:scale-[0.98]"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              {t.accion.label}
            </button>
          )}
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            aria-label="Cerrar notificación"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
