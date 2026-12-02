import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Activity,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  RefreshCw,
  Shield,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import type {
  BitacoraCambioItem,
  RolSesion,
  UsuarioInstitucionalPublico,
} from '../shared/contracts/radar-v2-contracts';
import type { OpcionEstablecimientoAcceso } from './ModalAccesoDirectivo';
import { RadarEmptyState, RadarSkeleton } from './ui/EstadosVisuales';

interface PanelAdministracionProps {
  establecimientosDisponibles: OpcionEstablecimientoAcceso[];
  onNotificar?: (mensaje: string, tipo?: 'success' | 'info') => void;
}

type SubTabAdmin = 'usuarios' | 'bitacora';

const ACCION_LABELS: Record<string, string> = {
  LOGIN: 'Inicio de sesión',
  CREAR_USUARIO: 'Creación de usuario',
  ACTUALIZAR_USUARIO: 'Actualización de usuario',
  EJECUTAR_AUDITORIA: 'Auditoría documental IA',
  ACTUALIZAR_HALLAZGO: 'Cambio estado hallazgo',
  CREAR_ESTABLECIMIENTO: 'Registro establecimiento',
  CREAR_ACCION_PME: 'Nueva acción PME',
  ACTUALIZAR_ACCION_PME: 'Avance acción PME',
};

function resumirDetalleBitacora(detalleJson: string | null): string {
  if (!detalleJson) return '—';
  try {
    const obj = JSON.parse(detalleJson) as Record<string, unknown>;
    const partes: string[] = [];
    if (typeof obj.modo === 'string') {
      partes.push(obj.modo === 'multitenant_d1' ? 'Cuenta D1' : 'Clave maestra');
    }
    if (typeof obj.email === 'string') partes.push(`Usuario: ${obj.email}`);
    if (typeof obj.rol === 'string') partes.push(`Rol: ${obj.rol}`);
    if (typeof obj.activo === 'boolean') partes.push(obj.activo ? 'Activado' : 'Desactivado');
    if (obj.rotacion_password === true) partes.push('Clave rotada');
    if (typeof obj.codigo_accion === 'string') partes.push(`Acción ${obj.codigo_accion}`);
    if (typeof obj.estado_resolucion === 'string') partes.push(`Estado: ${obj.estado_resolucion}`);
    if (typeof obj.coherencia_global === 'number') partes.push(`Coherencia ${obj.coherencia_global}%`);
    if (typeof obj.exposicion_utm_max === 'number') partes.push(`Exposición ${obj.exposicion_utm_max} UTM`);
    if (typeof obj.rbd === 'number') partes.push(`RBD ${obj.rbd}`);
    if (typeof obj.porcentaje_implementacion_actual === 'number') {
      partes.push(`Avance ${obj.porcentaje_implementacion_actual}%`);
    }
    if (partes.length > 0) return partes.join(' · ');
    return Object.entries(obj)
      .slice(0, 3)
      .map(([k, v]) => `${k}: ${String(v)}`)
      .join(' · ');
  } catch {
    return detalleJson.slice(0, 100);
  }
}

export function PanelAdministracion({
  establecimientosDisponibles,
  onNotificar,
}: PanelAdministracionProps) {
  const [subTab, setSubTab] = useState<SubTabAdmin>('usuarios');

  // Estado Usuarios
  const [usuarios, setUsuarios] = useState<UsuarioInstitucionalPublico[]>([]);
  const [cargandoUsuarios, setCargandoUsuarios] = useState(false);
  const [errorUsuarios, setErrorUsuarios] = useState<string | null>(null);

  // Formulario nuevo usuario
  const [nombreCompleto, setNombreCompleto] = useState('');
  const [email, setEmail] = useState('');
  const [rol, setRol] = useState<RolSesion>('DIRECTOR');
  const [establecimientoId, setEstablecimientoId] = useState(
    establecimientosDisponibles[0]?.id ?? ''
  );
  const [password, setPassword] = useState('');
  const [mostrarPassword, setMostrarPassword] = useState(false);
  const [creandoUsuario, setCreandoUsuario] = useState(false);

  // Rotación inline de contraseña
  const [rotandoUserId, setRotandoUserId] = useState<string | null>(null);
  const [nuevaClaveRotacion, setNuevaClaveRotacion] = useState('');
  const [guardandoPatchId, setGuardandoPatchId] = useState<string | null>(null);

  // Estado Bitácora
  const [registros, setRegistros] = useState<BitacoraCambioItem[]>([]);
  const [cargandoBitacora, setCargandoBitacora] = useState(false);
  const [errorBitacora, setErrorBitacora] = useState<string | null>(null);
  const [filtroEstabId, setFiltroEstabId] = useState<string>('TODOS');

  const mapaEstablecimientos = useMemo(() => {
    const map = new Map<string, OpcionEstablecimientoAcceso>();
    for (const e of establecimientosDisponibles) {
      map.set(e.id, e);
    }
    return map;
  }, [establecimientosDisponibles]);

  const etiquetaEstablecimiento = (id: string | null) => {
    if (!id) return 'Red Completa (Sostenedor)';
    const match = mapaEstablecimientos.get(id);
    if (match) return `RBD ${match.rbd}-${match.dv_rbd} · ${match.nombre}`;
    return id;
  };

  const cargarUsuarios = useCallback(async () => {
    setCargandoUsuarios(true);
    setErrorUsuarios(null);
    try {
      const res = await fetch('/api/admin/usuarios');
      const json = (await res.json()) as {
        ok?: boolean;
        usuarios?: UsuarioInstitucionalPublico[];
        error?: string;
      };
      if (!res.ok) {
        setErrorUsuarios(json.error ?? 'No se pudo cargar la nómina de usuarios.');
        return;
      }
      setUsuarios(json.usuarios ?? []);
    } catch {
      setErrorUsuarios('Error de red al consultar /api/admin/usuarios.');
    } finally {
      setCargandoUsuarios(false);
    }
  }, []);

  const cargarBitacora = useCallback(async () => {
    setCargandoBitacora(true);
    setErrorBitacora(null);
    try {
      const qs =
        filtroEstabId !== 'TODOS'
          ? `?establecimiento_id=${encodeURIComponent(filtroEstabId)}&limit=50`
          : '?limit=50';
      const res = await fetch(`/api/admin/bitacora${qs}`);
      const json = (await res.json()) as {
        ok?: boolean;
        registros?: BitacoraCambioItem[];
        error?: string;
      };
      if (!res.ok) {
        setErrorBitacora(json.error ?? 'No se pudo cargar la bitácora de cambios.');
        return;
      }
      setRegistros(json.registros ?? []);
    } catch {
      setErrorBitacora('Error de red al consultar /api/admin/bitacora.');
    } finally {
      setCargandoBitacora(false);
    }
  }, [filtroEstabId]);

  useEffect(() => {
    void cargarUsuarios();
  }, [cargarUsuarios]);

  useEffect(() => {
    if (subTab === 'bitacora') {
      void cargarBitacora();
    }
  }, [subTab, cargarBitacora]);

  const manejarCrearUsuario = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < 10) {
      onNotificar?.('La contraseña debe tener al menos 10 caracteres.', 'info');
      return;
    }
    if (rol === 'DIRECTOR' && !establecimientoId) {
      onNotificar?.('Debes seleccionar un establecimiento para rol Director.', 'info');
      return;
    }

    setCreandoUsuario(true);
    try {
      const res = await fetch('/api/admin/usuarios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nombre_completo: nombreCompleto.trim(),
          email: email.trim().toLowerCase(),
          rol,
          establecimiento_id: rol === 'DIRECTOR' ? establecimientoId : null,
          password,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        usuario?: UsuarioInstitucionalPublico;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        onNotificar?.(json.error ?? 'No se pudo crear el usuario.', 'info');
        return;
      }
      setNombreCompleto('');
      setEmail('');
      setPassword('');
      onNotificar?.(`Usuario ${json.usuario?.email ?? ''} creado correctamente`, 'success');
      await cargarUsuarios();
    } catch {
      onNotificar?.('Error de red al crear usuario en D1.', 'info');
    } finally {
      setCreandoUsuario(false);
    }
  };

  const toggleActivoUsuario = async (u: UsuarioInstitucionalPublico) => {
    setGuardandoPatchId(u.id);
    try {
      const res = await fetch(`/api/admin/usuarios/${encodeURIComponent(u.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ activo: !u.activo }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        onNotificar?.(json.error ?? 'No se pudo actualizar el estado del usuario.', 'info');
        return;
      }
      onNotificar?.(
        `Usuario ${u.email} ${!u.activo ? 'activado' : 'desactivado'} correctamente`,
        'success'
      );
      await cargarUsuarios();
    } catch {
      onNotificar?.('Error de red al actualizar usuario.', 'info');
    } finally {
      setGuardandoPatchId(null);
    }
  };

  const confirmarRotacionClave = async (u: UsuarioInstitucionalPublico) => {
    if (nuevaClaveRotacion.length < 10) {
      onNotificar?.('La nueva contraseña debe tener al menos 10 caracteres.', 'info');
      return;
    }
    setGuardandoPatchId(u.id);
    try {
      const res = await fetch(`/api/admin/usuarios/${encodeURIComponent(u.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: nuevaClaveRotacion }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        onNotificar?.(json.error ?? 'No se pudo rotar la contraseña.', 'info');
        return;
      }
      setRotandoUserId(null);
      setNuevaClaveRotacion('');
      onNotificar?.(`Contraseña rotada para ${u.email}`, 'success');
      await cargarUsuarios();
    } catch {
      onNotificar?.('Error de red al rotar contraseña.', 'info');
    } finally {
      setGuardandoPatchId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="radar-card rounded-xl border p-5 transition-colors duration-200">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                Administración Multi-Tenant y Bitácora de Cambios
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Gestión de cuentas institucionales por RBD (PBKDF2-SHA256) y trazabilidad inmutable de operaciones en D1
              </p>
            </div>
          </div>

          {/* Sub-pestañas */}
          <div className="flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] p-1 print:hidden">
            <button
              type="button"
              onClick={() => setSubTab('usuarios')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                subTab === 'usuarios'
                  ? 'bg-[var(--accent)] text-[var(--accent-on)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Usuarios y Roles por RBD
            </button>
            <button
              type="button"
              onClick={() => setSubTab('bitacora')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                subTab === 'bitacora'
                  ? 'bg-[var(--accent)] text-[var(--accent-on)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              Bitácora de Cambios
            </button>
          </div>
        </div>
      </div>

      {/* SUB-PESTAÑA 1: USUARIOS Y ROLES POR RBD */}
      {subTab === 'usuarios' && (
        <div className="space-y-6">
          {/* Formulario de creación */}
          <form
            onSubmit={(e) => void manejarCrearUsuario(e)}
            className="radar-card rounded-xl border p-5 print:hidden"
          >
            <div className="mb-4 flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-[var(--accent)]" />
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Crear Cuenta Institucional
              </h3>
            </div>

            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
              <div>
                <label
                  htmlFor="admin-nombre"
                  className="block text-xs font-medium text-[var(--text-primary)]"
                >
                  Nombre completo
                </label>
                <input
                  id="admin-nombre"
                  type="text"
                  required
                  minLength={3}
                  value={nombreCompleto}
                  onChange={(e) => setNombreCompleto(e.target.value)}
                  placeholder="Ej. María González Pérez"
                  className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-email"
                  className="block text-xs font-medium text-[var(--text-primary)]"
                >
                  Correo electrónico institucional
                </label>
                <input
                  id="admin-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="director.rbd8421@slep.cl"
                  className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-rol"
                  className="block text-xs font-medium text-[var(--text-primary)]"
                >
                  Rol institucional
                </label>
                <select
                  id="admin-rol"
                  value={rol}
                  onChange={(e) => setRol(e.target.value as RolSesion)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                >
                  <option value="DIRECTOR">DIRECTOR (Acotado a un RBD)</option>
                  <option value="SOSTENEDOR">SOSTENEDOR (Red Completa + Admin)</option>
                </select>
              </div>

              {rol === 'DIRECTOR' && (
                <div>
                  <label
                    htmlFor="admin-establecimiento"
                    className="block text-xs font-medium text-[var(--text-primary)]"
                  >
                    Establecimiento asignado (RBD)
                  </label>
                  <select
                    id="admin-establecimiento"
                    value={establecimientoId}
                    onChange={(e) => setEstablecimientoId(e.target.value)}
                    required
                    className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  >
                    {establecimientosDisponibles.map((e) => (
                      <option key={e.id} value={e.id}>
                        RBD {e.rbd}-{e.dv_rbd} · {e.nombre} ({e.origen === 'd1' ? 'D1' : 'Demo'})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label
                  htmlFor="admin-password"
                  className="block text-xs font-medium text-[var(--text-primary)]"
                >
                  Contraseña inicial (mín. 10 caracteres)
                </label>
                <div className="relative mt-1">
                  <input
                    id="admin-password"
                    type={mostrarPassword ? 'text' : 'password'}
                    required
                    minLength={10}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 10 caracteres..."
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

              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={creandoUsuario}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-on)] transition duration-150 hover:bg-[var(--accent-hover)] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {creandoUsuario ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <UserPlus className="h-3.5 w-3.5" />
                  )}
                  Crear Usuario en D1
                </button>
              </div>
            </div>
          </form>

          {/* Tabla de Usuarios */}
          <div className="radar-card rounded-xl border p-5">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Nómina de Usuarios Institucionales ({usuarios.length})
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Las contraseñas se almacenan cifradas con PBKDF2-SHA256 y nunca se exponen en API
                </p>
              </div>
              <button
                type="button"
                onClick={() => void cargarUsuarios()}
                disabled={cargandoUsuarios}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)] print:hidden"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${cargandoUsuarios ? 'animate-spin' : ''}`} />
                Refrescar
              </button>
            </div>

            {errorUsuarios && (
              <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-500/35 dark:bg-red-500/10 dark:text-red-300">
                {errorUsuarios}
              </div>
            )}

            <div className="radar-table-wrap">
              <table className="w-full min-w-[820px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                    <th className="px-3.5 py-2.5">Nombre</th>
                    <th className="whitespace-nowrap px-3 py-2.5">Correo</th>
                    <th className="whitespace-nowrap px-3 py-2.5">Rol</th>
                    <th className="px-3 py-2.5">Establecimiento / RBD</th>
                    <th className="whitespace-nowrap px-3 py-2.5">Estado</th>
                    <th className="whitespace-nowrap px-3 py-2.5">Último acceso</th>
                    <th className="whitespace-nowrap px-3.5 py-2.5 text-right print:hidden">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {cargandoUsuarios && usuarios.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-3">
                        <RadarSkeleton variant="table" rows={3} label="Cargando nómina de usuarios..." />
                      </td>
                    </tr>
                  ) : usuarios.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-4">
                        <RadarEmptyState
                          icono={<Users className="h-5 w-5" />}
                          titulo="Sin cuentas institucionales registradas"
                          descripcion="Aún no hay usuarios creados en D1. Utiliza el formulario superior para registrar la primera cuenta de Sostenedor o Director."
                        />
                      </td>
                    </tr>
                  ) : (
                    usuarios.map((u) => (
                      <tr key={u.id} className="align-middle hover:bg-[var(--bg-surface-2)]/60">
                        <td className="py-3 pr-4 font-medium text-[var(--text-primary)]">
                          {u.nombre_completo}
                        </td>
                        <td className="py-3 pr-4 font-mono text-[11px] text-[var(--text-secondary)]">
                          {u.email}
                        </td>
                        <td className="py-3 pr-4">
                          <span
                            className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                              u.rol === 'SOSTENEDOR'
                                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                                : 'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-500/35 dark:bg-sky-500/15 dark:text-sky-300'
                            }`}
                          >
                            {u.rol}
                          </span>
                        </td>
                        <td className="py-3 pr-4 text-[var(--text-secondary)]">
                          {etiquetaEstablecimiento(u.establecimiento_id)}
                        </td>
                        <td className="py-3 pr-4">
                          {u.activo ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" /> Activo
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                              <XCircle className="h-3 w-3" /> Inactivo
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-4 font-mono text-[11px] text-[var(--text-secondary)]">
                          {u.ultimo_acceso ?? 'Sin accesos'}
                        </td>
                        <td className="py-3 text-right print:hidden">
                          {rotandoUserId === u.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <input
                                type="password"
                                minLength={10}
                                value={nuevaClaveRotacion}
                                onChange={(e) => setNuevaClaveRotacion(e.target.value)}
                                placeholder="Nueva clave (≥10)"
                                className="w-36 rounded border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2 py-1 text-[11px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                              />
                              <button
                                type="button"
                                disabled={guardandoPatchId === u.id}
                                onClick={() => void confirmarRotacionClave(u)}
                                className="rounded bg-[var(--accent)] px-2 py-1 text-[11px] font-semibold text-[var(--accent-on)] hover:bg-[var(--accent-hover)] disabled:opacity-50"
                              >
                                Guardar
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRotandoUserId(null);
                                  setNuevaClaveRotacion('');
                                }}
                                className="rounded border border-[var(--border-subtle)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                              >
                                Cancelar
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={guardandoPatchId === u.id}
                                onClick={() => void toggleActivoUsuario(u)}
                                className="rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface-2)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--accent)] disabled:opacity-50"
                              >
                                {u.activo ? 'Desactivar' : 'Activar'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRotandoUserId(u.id);
                                  setNuevaClaveRotacion('');
                                }}
                                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface-2)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
                              >
                                <KeyRound className="h-3 w-3 text-[var(--accent)]" />
                                Rotar clave
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUB-PESTAÑA 2: BITÁCORA DE CAMBIOS */}
      {subTab === 'bitacora' && (
        <div className="radar-card rounded-xl border p-5">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Bitácora Institucional de Cambios ({registros.length})
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Eventos recientes de autenticación, administración de cuentas, auditorías IA y gestión PME (sin PII estudiantil)
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <select
                aria-label="Filtrar bitácora por establecimiento"
                value={filtroEstabId}
                onChange={(e) => setFiltroEstabId(e.target.value)}
                className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="TODOS">Todos los establecimientos</option>
                {establecimientosDisponibles.map((e) => (
                  <option key={e.id} value={e.id}>
                    RBD {e.rbd}-{e.dv_rbd} · {e.nombre}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => void cargarBitacora()}
                disabled={cargandoBitacora}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${cargandoBitacora ? 'animate-spin' : ''}`} />
                Refrescar
              </button>
            </div>
          </div>

          {errorBitacora && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-500/35 dark:bg-red-500/10 dark:text-red-300">
              {errorBitacora}
            </div>
          )}

          <div className="radar-table-wrap">
            <table className="w-full min-w-[840px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                  <th className="whitespace-nowrap px-3.5 py-2.5">Fecha / Hora (UTC)</th>
                  <th className="whitespace-nowrap px-3 py-2.5">Usuario</th>
                  <th className="whitespace-nowrap px-3 py-2.5">Acción</th>
                  <th className="whitespace-nowrap px-3 py-2.5">Entidad</th>
                  <th className="px-3 py-2.5">Establecimiento</th>
                  <th className="px-3.5 py-2.5">Resumen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {cargandoBitacora && registros.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-3">
                      <RadarSkeleton variant="table" rows={4} label="Cargando bitácora de cambios..." />
                    </td>
                  </tr>
                ) : registros.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-4">
                      <RadarEmptyState
                        icono={<Activity className="h-5 w-5" />}
                        titulo="Sin eventos en la bitácora"
                        descripcion="No existen registros de cambios para el establecimiento seleccionado. Las operaciones de acceso, usuarios, PME y auditoría IA se registrarán aquí automáticamente."
                        accion={
                          filtroEstabId !== 'TODOS'
                            ? {
                                label: 'Ver todos los establecimientos',
                                onClick: () => setFiltroEstabId('TODOS'),
                              }
                            : undefined
                        }
                      />
                    </td>
                  </tr>
                ) : (
                  registros.map((r) => (
                    <tr key={r.id} className="align-top hover:bg-[var(--bg-surface-2)]/60">
                      <td className="py-3 pr-4 whitespace-nowrap font-mono text-[11px] text-[var(--text-secondary)]">
                        {r.creado_en}
                      </td>
                      <td className="py-3 pr-4">
                        <div className="font-mono text-[11px] text-[var(--text-primary)]">
                          {r.usuario_email}
                        </div>
                        <span
                          className={`mt-0.5 inline-block rounded border px-1.5 py-0.2 text-[10px] font-semibold ${
                            r.rol === 'SOSTENEDOR'
                              ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                              : 'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-500/35 dark:bg-sky-500/15 dark:text-sky-300'
                          }`}
                        >
                          {r.rol}
                        </span>
                      </td>
                      <td className="py-3 pr-4 font-semibold text-[var(--text-primary)]">
                        {ACCION_LABELS[r.accion] ?? r.accion}
                      </td>
                      <td className="py-3 pr-4 font-mono text-[11px] text-[var(--text-secondary)]">
                        {r.entidad}
                      </td>
                      <td className="py-3 pr-4 text-[var(--text-secondary)]">
                        {etiquetaEstablecimiento(r.establecimiento_id)}
                      </td>
                      <td className="py-3 text-[var(--text-secondary)]">
                        {resumirDetalleBitacora(r.detalle_json)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
