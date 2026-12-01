import { CheckCircle2, Info, X } from 'lucide-react';

export interface ToastItem {
  id: string;
  mensaje: string;
  tipo: 'success' | 'info';
}

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex max-w-sm flex-col gap-2 print:hidden">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="radar-card pointer-events-auto flex items-center gap-2.5 rounded-xl border border-[var(--border-strong)] px-3.5 py-2.5 text-xs shadow-lg transition-all duration-200"
        >
          {t.tipo === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <Info className="h-4 w-4 shrink-0 text-[var(--accent)]" />
          )}
          <span className="flex-1 font-medium text-[var(--text-primary)]">{t.mensaje}</span>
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
