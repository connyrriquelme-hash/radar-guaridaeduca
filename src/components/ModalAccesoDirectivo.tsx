import { useEffect, useState, type FormEvent } from 'react';
import {
  Building2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  School,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { RolSesion } from '../shared/contracts/radar-v2-contracts';
import { IlustracionAccesoDirectivo } from './ui/IlustracionesEducativas';

export interface OpcionEstablecimientoAcceso {
  id: string;
  rbd: number;
  dv_rbd: string;
  nombre: string;
  origen: 'd1' | 'demo';
}

export interface SesionIniciadaPayload {
  usuario_id: string | null;
  email: string | null;
  rol: RolSesion;
  establecimiento_id: string | null;
}

interface ModalAccesoDirectivoProps {
  abierto: boolean;
  modoFallbackLocal: boolean;
  establecimientosDisponibles: OpcionEstablecimientoAcceso[];
  establecimientoPorDefectoId?: string;
  onCerrar: () => void;
  onAutenticado: (sesion: SesionIniciadaPayload) => void;
}

type ModoLogin = 'cuenta' | 'clave_maestra';

export function ModalAccesoDirectivo({
  abierto,
  modoFallbackLocal,
  establecimientosDisponibles,
  establecimientoPorDefectoId,
  onCerrar,
  onAutenticado,
}: ModalAccesoDirectivoProps) {
  const [modo, setModo] = useState<ModoLogin>('cuenta');

  // Modo 1: Cuenta Institucional (Multi-Tenant D1)
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mostrarPassword, setMostrarPassword] = useState(false);

  // Modo 2: Clave Maestra (Acceso Rápido retrocompatible)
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

    let payload: Record<string, unknown>;
    if (modo === 'cuenta') {
      if (!email.trim() || !password) {
        setError('Ingresa tu correo institucional y contraseña.');
        return;
      }
      payload = {
        email: email.trim().toLowerCase(),
        password,
      };
    } else {
      if (rol === 'DIRECTOR' && !establecimientoId) {
        setError('Selecciona un establecimiento para iniciar sesión como Dirección.');
        return;
      }
      payload = {
        access_code: clave,
        rol,
        establecimiento_id: rol === 'DIRECTOR' ? establecimientoId : null,
      };
    }

    setCargando(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        usuario_id?: string | null;
        email?: string | null;
        rol?: RolSesion;
        establecimiento_id?: string | null;
      };
      if (!res.ok || !json.ok) {
        if (res.status === 429) {
          setError(
            json.error ??
              'Demasiados intentos fallidos de inicio de sesión. Espera 15 minutos antes de volver a intentarlo.'
          );
          return;
        }
        setError(json.error ?? 'Credenciales institucionales inválidas.');
        return;
      }
      setClave('');
      setPassword('');
      onAutenticado({
        usuario_id: json.usuario_id ?? null,
        email: json.email ?? (modo === 'cuenta' ? email.trim().toLowerCase() : null),
        rol: json.rol ?? (modo === 'clave_maestra' ? rol : 'SOSTENEDOR'),
        establecimiento_id:
          json.establecimiento_id ??
          (modo === 'clave_maestra' && rol === 'DIRECTOR' ? establecimientoId : null),
      });
      onCerrar();
    } catch {
      setError('No se pudo conectar con /api/auth/login.');
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="radar-animate-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs print:hidden">
      <div className="radar-card-elevated radar-animate-modal w-full max-w-md rounded-xl border p-6 transition-colors duration-200">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3.5">
          <div className="flex items-center gap-3">
            <IlustracionAccesoDirectivo className="h-10 w-10 shrink-0" />
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Acceso Directivo Institucional
              </h3>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Radar Inclusivo · por GuaridaEduca
              </p>
            </div>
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

        {/* Conmutador de 2 pestañas */}
        <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] p-1">
          <button
            type="button"
            onClick={() => {
              setModo('cuenta');
              setError(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-semibold transition ${
              modo === 'cuenta'
                ? 'bg-[var(--accent)] text-[var(--accent-on)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Mail className="h-3.5 w-3.5 shrink-0" />
            <span>Cuenta Institucional</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setModo('clave_maestra');
              setError(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-semibold transition ${
              modo === 'clave_maestra'
                ? 'bg-[var(--accent)] text-[var(--accent-on)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5 shrink-0" />
            <span>Clave Maestra</span>
          </button>
        </div>

        {modo === 'clave_maestra' && modoFallbackLocal && (
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-[11px] text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>
              Entorno local detectado sin <code>RADAR_ACCESS_CODE</code>: clave por defecto{' '}
              <code className="font-bold">GUARIDA-2026</code>.
            </span>
          </div>
        )}

        <form onSubmit={(e) => void manejarSubmit(e)} className="mt-4 space-y-3.5">
          {modo === 'cuenta' ? (
            <>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                Inicia sesión con tu correo y contraseña institucionales asignados por el Sostenedor / SLEP (sesión firmada HttpOnly).
              </p>

              <div>
                <label
                  htmlFor="login-email"
                  className="block text-xs font-medium text-[var(--text-primary)]"
                >
                  Correo institucional
                </label>
                <input
                  id="login-email"
                  type="email"
                  autoFocus
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="direccion@colegio.cl"
                  className="mt-1.5 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-medium text-[var(--text-primary)]"
                >
                  Contraseña
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="login-password"
                    type={mostrarPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Ingresa tu contraseña..."
                    className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] py-2 pl-3 pr-9 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setMostrarPassword((v) => !v)}
                    aria-label={mostrarPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    className="absolute right-2.5 top-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    {mostrarPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                Acceso rápido institucional con clave maestra para pruebas o administración inicial del sostenedor.
              </p>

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
                        RBD {estab.rbd}-{estab.dv_rbd} · {estab.nombre} (
                        {estab.origen === 'd1' ? 'D1' : 'Demo'})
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
                  Clave maestra institucional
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
            </>
          )}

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
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-on)] transition duration-150 hover:bg-[var(--accent-hover)] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {cargando && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {modo === 'cuenta'
                ? 'Ingresar con Cuenta'
                : rol === 'DIRECTOR'
                  ? 'Iniciar como Dirección'
                  : 'Iniciar como Sostenedor'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
