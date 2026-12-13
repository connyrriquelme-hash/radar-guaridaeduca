import type { ReactNode } from 'react';
import { Inbox } from 'lucide-react';

interface RadarSkeletonProps {
  variant?: 'kpi-grid' | 'table' | 'panel';
  rows?: number;
  label?: string;
}

export function RadarSkeleton({
  variant = 'panel',
  rows = 4,
  label = 'Cargando información institucional...',
}: RadarSkeletonProps) {
  if (variant === 'kpi-grid') {
    return (
      <div className="space-y-4" role="status" aria-label={label}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="radar-card rounded-xl border p-5">
              <div className="flex items-center justify-between">
                <div
                  className="h-3 w-28 animate-pulse rounded"
                  style={{ backgroundColor: 'var(--bg-subtle)' }}
                />
                <div
                  className="h-4 w-4 animate-pulse rounded"
                  style={{ backgroundColor: 'var(--bg-subtle)' }}
                />
              </div>
              <div
                className="mt-3.5 h-8 w-24 animate-pulse rounded-md"
                style={{ backgroundColor: 'var(--bg-subtle)' }}
              />
              <div
                className="mt-3 h-3 w-40 animate-pulse rounded"
                style={{ backgroundColor: 'var(--bg-subtle)' }}
              />
            </div>
          ))}
        </div>
        <div className="radar-card rounded-xl border p-5">
          <div
            className="h-4 w-56 animate-pulse rounded"
            style={{ backgroundColor: 'var(--bg-subtle)' }}
          />
          <div className="mt-4 space-y-2.5">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="h-10 w-full animate-pulse rounded-lg"
                style={{ backgroundColor: 'var(--bg-subtle)' }}
              />
            ))}
          </div>
        </div>
        <span className="sr-only">{label}</span>
      </div>
    );
  }

  if (variant === 'table') {
    return (
      <div className="space-y-2.5 py-2" role="status" aria-label={label}>
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="flex items-center justify-between gap-4 rounded-lg border border-[var(--border-subtle)] px-3 py-3"
          >
            <div className="flex flex-1 items-center gap-3">
              <div
                className="h-3.5 w-32 animate-pulse rounded"
                style={{ backgroundColor: 'var(--bg-subtle)' }}
              />
              <div
                className="h-3.5 w-44 animate-pulse rounded"
                style={{ backgroundColor: 'var(--bg-subtle)' }}
              />
            </div>
            <div
              className="h-5 w-20 animate-pulse rounded-full"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            />
            <div
              className="h-3.5 w-24 animate-pulse rounded"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            />
          </div>
        ))}
        <span className="sr-only">{label}</span>
      </div>
    );
  }

  return (
    <div className="radar-card rounded-xl border p-6" role="status" aria-label={label}>
      <div
        className="h-4 w-48 animate-pulse rounded"
        style={{ backgroundColor: 'var(--bg-subtle)' }}
      />
      <div
        className="mt-3 h-3 w-72 animate-pulse rounded"
        style={{ backgroundColor: 'var(--bg-subtle)' }}
      />
      <div
        className="mt-5 h-44 w-full animate-pulse rounded-lg"
        style={{ backgroundColor: 'var(--bg-subtle)' }}
      />
      <span className="sr-only">{label}</span>
    </div>
  );
}

interface RadarEmptyStateProps {
  titulo: string;
  descripcion: string;
  icono?: ReactNode;
  accion?: {
    label: string;
    onClick: () => void;
  };
}

export function RadarEmptyState({
  titulo,
  descripcion,
  icono,
  accion,
}: RadarEmptyStateProps) {
  return (
    <div className="radar-surface-2 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-strong)] px-6 py-9 text-center">
      <div className="flex min-h-11 min-w-11 items-center justify-center rounded-2xl text-[var(--text-secondary)]">
        {icono ?? (
          <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <Inbox className="h-5 w-5" />
          </div>
        )}
      </div>
      <h4 className="mt-3 text-sm font-semibold text-[var(--text-primary)]">{titulo}</h4>
      <p className="mt-1 max-w-md text-xs leading-relaxed text-[var(--text-secondary)]">
        {descripcion}
      </p>
      {accion && (
        <button
          type="button"
          onClick={accion.onClick}
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-text)] transition hover:opacity-90 print:hidden"
        >
          {accion.label}
        </button>
      )}
    </div>
  );
}
