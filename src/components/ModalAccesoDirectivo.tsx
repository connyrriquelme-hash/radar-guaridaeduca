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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-md rounded-xl border border-[#2C3042] bg-[#14161D] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#232634] pb-3">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-[#b57edc]" />
            <h3 className="text-sm font-semibold text-zinc-100">
              Acceso Directivo Institucional
            </h3>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            className="text-zinc-400 hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-zinc-400">
          Para proteger tu base de datos Cloudflare D1 y controlar la cuota diaria de llamadas a Gemini 2.5 Flash, ingresa la clave de acceso institucional (sesión firmada HMAC-SHA256 en cookie HttpOnly).
        </p>

        {modoFallbackLocal && (
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-[11px] text-emerald-300">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>
              Entorno local detectado sin <code>RADAR_ACCESS_CODE</code>: clave por defecto{' '}
              <code className="font-bold">GUARIDA-2026</code>.
            </span>
          </div>
        )}

        <form onSubmit={(e) => void manejarSubmit(e)} className="mt-4 space-y-3">
          <div>
            <label htmlFor="clave-institucional" className="block text-xs font-medium text-zinc-300">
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
              className="mt-1.5 w-full rounded-lg border border-[#2C3042] bg-[#0A0A0C] px-3 py-2 font-mono text-xs text-zinc-100 focus:border-[#b57edc] focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-red-500/35 bg-red-500/10 p-2.5 text-xs text-red-300">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onCerrar}
              className="rounded-lg border border-[#262938] bg-[#0F1117] px-3.5 py-2 text-xs text-zinc-300"
            >
              Seguir en Demo
            </button>
            <button
              type="submit"
              disabled={cargando}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#b57edc] px-4 py-2 text-xs font-semibold text-[#0A0A0C] hover:bg-[#c695e9] disabled:opacity-50"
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
