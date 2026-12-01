import { useEffect, useState, type FormEvent } from 'react';
import { Building2, KeyRound, Loader2, School, ShieldCheck, X } from 'lucide-react';
import type { RolSesion } from '../shared/contracts/radar-v2-contracts';

export interface OpcionEstablecimientoAcceso {
  id: string;
  rbd: number;
  dv_rbd: string;
  nombre: string;
  origen: 'd1' | 'demo';
}

interface ModalAccesoDirectivoProps {
  abierto: boolean;
  modoFallbackLocal: boolean;
  establecimientosDisponibles: OpcionEstablecimientoAcceso[];
  establecimientoPorDefectoId?: string;
  onCerrar: () => void;
  onAutenticado: (sesion: { rol: RolSesion; establecimiento_id: string | null }) => void;
}

export function ModalAccesoDirectivo({
  abierto,
  modoFallbackLocal,
  establecimientosDisponibles,
  establecimientoPorDefectoId,
  onCerrar,
  onAutenticado,
}: ModalAccesoDirectivoProps) {
  const [rol, setRol] = useState<RolSesion>('SOSTENEDOR');
  const [establecimientoId, setEstablecimientoId] = useState<string>(
    establecimientoPorDefectoId ?? establecimientosDisponibles[0]?.id ?? ''
  );
  const [clave, setClave] = useState('');
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (abierto) {
      setError(null);
      if (
        establecimientoPorDefectoId &&
        establecimientosDisponibles.some((e) => e.id === establecimientoPorDefectoId)
      ) {
        setEstablecimientoId(establecimientoPorDefectoId);
      } else if (!establecimientoId && establecimientosDisponibles[0]) {
        setEstablecimientoId(establecimientosDisponibles[0].id);
      }
    }
  }, [abierto, establecimientoPorDefectoId, establecimientosDisponibles, establecimientoId]);

  if (!abierto) return null;

  const manejarSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (rol === 'DIRECTOR' && !establecimientoId) {
      setError('Selecciona un establecimiento para iniciar sesión como Dirección.');
      return;
    }

    setCargando(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          access_code: clave,
          rol,
          establecimiento_id: rol === 'DIRECTOR' ? establecimientoId : null,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        rol?: RolSesion;
        establecimiento_id?: string | null;
      };
      if (!res.ok || !json.ok) {
        setError(json.error ?? 'Clave institucional inválida.');
        return;
      }
      setClave('');
      onAutenticado({
        rol: json.rol ?? rol,
        establecimiento_id:
          json.establecimiento_id ?? (rol === 'DIRECTOR' ? establecimientoId : null),
      });
      onCerrar();
    } catch {
      setError('No se pudo conectar con /api/auth/login (ejecuta con wrangler pages dev).');
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs print:hidden">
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
            aria-label="Cerrar modal de acceso"
            className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
          Selecciona el perfil de sesión firmada (cookie HttpOnly HMAC-SHA256) para operar sobre la base institucional y los motores de auditoría IA.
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

        <form onSubmit={(e) => void manejarSubmit(e)} className="mt-4 space-y-3.5">
          {/* Selector de Perfil de Acceso */}
          <div>
            <span className="block text-xs font-medium text-[var(--text-primary)]">
              Perfil de acceso
            </span>
            <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setRol('SOSTENEDOR')}
                className={`flex flex-col items-start gap-1 rounded-lg border p-2.5 text-left transition ${
                  rol === 'SOSTENEDOR'
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <Building2 className="h-3.5 w-3.5 shrink-0" />
                  <span>Sostenedor / SLEP</span>
                </div>
                <span className="text-[10px] leading-tight opacity-85">
                  Red completa de establecimientos
                </span>
              </button>

              <button
                type="button"
                onClick={() => setRol('DIRECTOR')}
                className={`flex flex-col items-start gap-1 rounded-lg border p-2.5 text-left transition ${
                  rol === 'DIRECTOR'
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <School className="h-3.5 w-3.5 shrink-0" />
                  <span>Dirección de Colegio</span>
                </div>
                <span className="text-[10px] leading-tight opacity-85">
                  Acotado a un RBD específico
                </span>
              </button>
            </div>
          </div>

          {/* Selector de Establecimiento cuando rol === DIRECTOR */}
          {rol === 'DIRECTOR' && (
            <div>
              <label
                htmlFor="establecimiento-director"
                className="block text-xs font-medium text-[var(--text-primary)]"
              >
                Establecimiento asignado (RBD)
              </label>
              <select
                id="establecimiento-director"
                value={establecimientoId}
                onChange={(e) => setEstablecimientoId(e.target.value)}
                required
                className="mt-1.5 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              >
                {establecimientosDisponibles.map((estab) => (
                  <option key={estab.id} value={estab.id}>
                    RBD {estab.rbd}-{estab.dv_rbd} · {estab.nombre} ({estab.origen === 'd1' ? 'D1' : 'Demo'})
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[10px] text-[var(--text-secondary)]">
                La sesión quedará firmada y restringida exclusivamente a este establecimiento.
              </p>
            </div>
          )}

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
              {rol === 'DIRECTOR' ? 'Iniciar como Dirección' : 'Iniciar como Sostenedor'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
