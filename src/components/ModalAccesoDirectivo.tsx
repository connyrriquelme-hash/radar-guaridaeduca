import { useState, type FormEvent } from 'react';
import { KeyRound, Loader2, ShieldCheck, X } from 'lucide-react';

interface ModalAccesoDirectivoProps {
  abierto: boolean;
  modoFallbackLocal: boolean;
  onCerrar: () => void;
  onAutenticado: () => void;
}

export function ModalAccesoDirectivo({
  abierto,
  modoFallbackLocal,
  onCerrar,
  onAutenticado,
}: ModalAccesoDirectivoProps) {
  const [clave, setClave] = useState('');
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!abierto) return null;

  const manejarSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setCargando(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ access_code: clave }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setError(json.error ?? 'Clave institucional inválida.');
        return;
      }
      setClave('');
      onAutenticado();
      onCerrar();
    } catch {
      setError('No se pudo conectar con /api/auth/login (ejecuta con wrangler pages dev).');
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs">
      <div className="radar-card w-full max-w-md rounded-xl border p-6 shadow-2xl transition-colors duration-200">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-[var(--accent)]" />
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Acceso Directivo Institucional
            </h3>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
          Para proteger tu base de datos Cloudflare D1 y controlar la cuota diaria de llamadas al motor IA, ingresa la clave de acceso institucional (sesión firmada HMAC-SHA256 en cookie HttpOnly).
        </p>

        {modoFallbackLocal && (
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-[11px] text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>
              Entorno local detectado sin <code>RADAR_ACCESS_CODE</code>: clave por defecto{' '}
              <code className="font-bold">GUARIDA-2026</code>.
            </span>
          </div>
        )}

        <form onSubmit={(e) => void manejarSubmit(e)} className="mt-4 space-y-3">
          <div>
            <label
              htmlFor="clave-institucional"
              className="block text-xs font-medium text-[var(--text-primary)]"
            >
              Clave de acceso institucional
            </label>
            <input
              id="clave-institucional"
              type="password"
              autoFocus
              required
              value={clave}
              onChange={(e) => setClave(e.target.value)}
              placeholder="Ingresa la clave institucional..."
              className="mt-1.5 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700 dark:border-red-500/35 dark:bg-red-500/10 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onCerrar}
              className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-2)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              Seguir en Demo
            </button>
            <button
              type="submit"
              disabled={cargando}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-on)] hover:bg-[var(--accent-hover)] disabled:opacity-50"
            >
              {cargando && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Iniciar Sesión Directiva
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
