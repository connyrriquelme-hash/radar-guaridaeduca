import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Building2,
  CalendarDays,
  ClipboardCheck,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Moon,
  Radar,
  Scale,
  Server,
  Shield,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import type {
  AccionPmeSnapshot,
  ContextoEvaluacionInstitucional,
  Dependencia,
  EstablecimientoRedSnapshot,
  ObligacionNormativa,
  ProtocoloReloj,
  ResumenCierreAnual,
  ResumenSostenedor,
  RolSesion,
  SintesisCierreAnualGemini,
} from './shared/contracts/radar-v2-contracts';
import { evaluarSaludInstitucional } from './shared/engine/evaluador-institucional';
import { construirResumenSostenedor } from './shared/engine/evaluador-sostenedor';
import {
  CATALOGO_NORMATIVO_CL_2026,
  construirCohorteRedDemo,
  DEMO_ESTABLECIMIENTOS,
} from './shared/data/demo-establecimientos';
import { useTheme } from './hooks/useTheme';
import { TableroEjecutivo } from './components/TableroEjecutivo';
import { PerfiladorNormativo } from './components/PerfiladorNormativo';
import { PmeYRelojes } from './components/PmeYRelojes';
import {
  AuditoriaDocumentalIA,
  type ResultadoAuditoriaUI,
} from './components/AuditoriaDocumentalIA';
import { CierreAnualPME } from './components/CierreAnualPME';
import { ConsolaSostenedor } from './components/ConsolaSostenedor';
import { PanelAdministracion } from './components/PanelAdministracion';
import { InformeEjecutivoPrint } from './components/InformeEjecutivoPrint';
import { DossierCierrePrint } from './components/DossierCierrePrint';
import {
  ModalAccesoDirectivo,
  type OpcionEstablecimientoAcceso,
} from './components/ModalAccesoDirectivo';
import { ToastContainer, type ToastItem } from './components/ToastContainer';
import {
  buscarNormaPorReferencia,
  DrawerNormaLegal,
} from './components/DrawerNormaLegal';
import { MESES_ESCOLARES } from './components/formatters';

type VistaActiva =
  | 'tablero'
  | 'sostenedor'
  | 'perfilador'
  | 'pme_relojes'
  | 'auditoria_ia'
  | 'cierre_anual'
  | 'administracion';
type DemoDependencia = Exclude<Dependencia, 'ADM_DELEGADA'>;
type ModoImpresion = 'informe_ejecutivo' | 'dossier_cierre';

interface EstablecimientoResumenD1 {
  id: string;
  rbd: number;
  dv_rbd: string;
  nombre: string;
  dependencia: Dependencia;
}

const DEMO_TABS: { id: DemoDependencia; label: string; sub: string }[] = [
  { id: 'MUNICIPAL_SLEP', label: 'Municipal / SLEP', sub: 'SEP + PIE + Compras Púb.' },
  { id: 'PARTICULAR_SUBVENCIONADO', label: 'Particular Subv.', sub: 'SEP + PIE + Fin. Comp.' },
  { id: 'PARTICULAR_PAGADO', label: 'Particular Pagado', sub: 'Sin SEP/PIE/SAE' },
];

export function App() {
  const { isDark, toggleTheme } = useTheme();
  const [vista, setVista] = useState<VistaActiva>('tablero');
  const [modoReal, setModoReal] = useState(false);
  const [colegiosReales, setColegiosReales] = useState<EstablecimientoResumenD1[]>([]);
  const [colegioRealId, setColegioRealId] = useState<string | null>(null);
  const [contextoReal, setContextoReal] = useState<ContextoEvaluacionInstitucional | null>(null);

  const [demoSeleccionada, setDemoSeleccionada] = useState<DemoDependencia>('MUNICIPAL_SLEP');
  const [mesEscolar, setMesEscolar] = useState<number>(9);
  const [origenMotor, setOrigenMotor] = useState<'api_pages' | 'motor_local'>('motor_local');
  const [contextoDemoOverride, setContextoDemoOverride] =
    useState<ContextoEvaluacionInstitucional | null>(null);

  const [auditoriaIa, setAuditoriaIa] = useState<ResultadoAuditoriaUI | null>(null);
  const [resumenCierre, setResumenCierre] = useState<ResumenCierreAnual | null>(null);
  const [sintesisCierreIa, setSintesisCierreIa] = useState<SintesisCierreAnualGemini | null>(null);
  const [resumenSostenedor, setResumenSostenedor] = useState<ResumenSostenedor | null>(null);
  const [cargandoSostenedor, setCargandoSostenedor] = useState(false);
  const [modoImpresion, setModoImpresion] = useState<ModoImpresion>('informe_ejecutivo');

  // Estado de sesión directiva (HMAC cookie HttpOnly) con roles y motor IA activo
  const [autenticado, setAutenticado] = useState(false);
  const [rolSesion, setRolSesion] = useState<RolSesion | null>(null);
  const [emailSesion, setEmailSesion] = useState<string | null>(null);
  const [establecimientoSesionId, setEstablecimientoSesionId] = useState<string | null>(null);
  const [modoFallbackLocal, setModoFallbackLocal] = useState(true);
  const [modalAuthAbierto, setModalAuthAbierto] = useState(false);
  const [motorIaInfo, setMotorIaInfo] = useState<{
    proveedor: 'groq' | 'gemini' | 'ninguno';
    modelo: string | null;
  }>({ proveedor: 'ninguno', modelo: null });
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [normaDrawer, setNormaDrawer] = useState<ObligacionNormativa | null>(null);
  const [busquedaMatrizInicial, setBusquedaMatrizInicial] = useState<string>('');

  const notificar = (mensaje: string, tipo: 'success' | 'info' = 'success') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, mensaje, tipo }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  };

  const abrirFichaNorma = (referencia: string) => {
    const encontrada = buscarNormaPorReferencia(referencia, CATALOGO_NORMATIVO_CL_2026);
    if (encontrada) {
      setNormaDrawer(encontrada);
    } else {
      notificar(`No se encontró ficha exacta para "${referencia}" en el catálogo SIE`, 'info');
    }
  };

  const verNormaEnMatriz = (codigoNorma: string) => {
    setBusquedaMatrizInicial(codigoNorma);
    setNormaDrawer(null);
    setVista('perfilador');
  };

  useEffect(() => {
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          json: {
            proveedor_ia_activo?: 'groq' | 'gemini' | 'ninguno';
            modelo_ia_activo?: string | null;
          } | null
        ) => {
          if (json?.proveedor_ia_activo) {
            setMotorIaInfo({
              proveedor: json.proveedor_ia_activo,
              modelo: json.modelo_ia_activo ?? null,
            });
          }
        }
      )
      .catch(() => {});

    fetch('/api/auth/estado')
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          json: {
            autenticado?: boolean;
            usuario_id?: string | null;
            email?: string | null;
            rol?: RolSesion | null;
            establecimiento_id?: string | null;
            modo_fallback_local?: boolean;
          } | null
        ) => {
          if (json) {
            setAutenticado(Boolean(json.autenticado));
            setRolSesion(json.autenticado ? (json.rol ?? 'SOSTENEDOR') : null);
            setEmailSesion(json.autenticado ? (json.email ?? null) : null);
            setEstablecimientoSesionId(
              json.autenticado && json.rol === 'DIRECTOR' ? (json.establecimiento_id ?? null) : null
            );
            setModoFallbackLocal(Boolean(json.modo_fallback_local));
          }
        }
      )
      .catch(() => {});

    fetch('/api/establecimientos')
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { establecimientos?: EstablecimientoResumenD1[] } | null) => {
        if (json?.establecimientos) {
          setColegiosReales(json.establecimientos);
        }
      })
      .catch(() => {});
  }, []);

  // Cargar contexto del establecimiento seleccionado (Demo o Real D1)
  useEffect(() => {
    let cancelado = false;

    async function cargar() {
      if (modoReal && colegioRealId) {
        try {
          const res = await fetch(
            `/api/establecimientos/${encodeURIComponent(colegioRealId)}/contexto?mes=${mesEscolar}`
          );
          if (res.ok) {
            const json = (await res.json()) as { contexto?: ContextoEvaluacionInstitucional };
            if (!cancelado && json.contexto) {
              setContextoReal(json.contexto);
              setOrigenMotor('api_pages');
            }
          }
        } catch {
          // Mantener estado actual
        }
        return;
      }

      try {
        const res = await fetch(`/api/demo/${demoSeleccionada}?mes=${mesEscolar}`);
        if (!res.ok) throw new Error('API no disponible');
        const json = (await res.json()) as { contexto: ContextoEvaluacionInstitucional };
        if (!cancelado && json.contexto) {
          setContextoDemoOverride(json.contexto);
          setOrigenMotor('api_pages');
        }
      } catch {
        if (!cancelado) {
          setContextoDemoOverride(null);
          setOrigenMotor('motor_local');
        }
      }
    }

    void cargar();
    return () => {
      cancelado = true;
    };
  }, [modoReal, colegioRealId, demoSeleccionada, mesEscolar]);

  const esDirectorBloqueado =
    autenticado && rolSesion === 'DIRECTOR' && Boolean(establecimientoSesionId);

  const establecimientosAcceso = useMemo<OpcionEstablecimientoAcceso[]>(() => {
    const lista: OpcionEstablecimientoAcceso[] = [];
    const vistos = new Set<string>();
    for (const c of colegiosReales) {
      vistos.add(c.id);
      lista.push({
        id: c.id,
        rbd: c.rbd,
        dv_rbd: c.dv_rbd,
        nombre: c.nombre,
        origen: 'd1',
      });
    }
    for (const entry of construirCohorteRedDemo(mesEscolar)) {
      if (!vistos.has(entry.contexto.perfil.id)) {
        vistos.add(entry.contexto.perfil.id);
        lista.push({
          id: entry.contexto.perfil.id,
          rbd: entry.contexto.perfil.rbd,
          dv_rbd: entry.contexto.perfil.dv_rbd,
          nombre: entry.contexto.perfil.nombre,
          origen: 'demo',
        });
      }
    }
    return lista;
  }, [colegiosReales, mesEscolar]);

  const estabDirectorAsignado = useMemo(() => {
    if (!esDirectorBloqueado || !establecimientoSesionId) return null;
    return establecimientosAcceso.find((e) => e.id === establecimientoSesionId) ?? null;
  }, [esDirectorBloqueado, establecimientoSesionId, establecimientosAcceso]);

  // Fijar contexto al establecimiento asignado cuando la sesión es DIRECTOR
  useEffect(() => {
    if (!esDirectorBloqueado || !establecimientoSesionId) return;
    const realMatch = colegiosReales.find((c) => c.id === establecimientoSesionId);
    if (realMatch) {
      setModoReal(true);
      setColegioRealId(realMatch.id);
      return;
    }
    const demoMatch = construirCohorteRedDemo(mesEscolar).find(
      (entry) => entry.contexto.perfil.id === establecimientoSesionId
    );
    if (demoMatch) {
      setModoReal(false);
      const dep = demoMatch.contexto.perfil.dependencia;
      if (
        dep === 'MUNICIPAL_SLEP' ||
        dep === 'PARTICULAR_SUBVENCIONADO' ||
        dep === 'PARTICULAR_PAGADO'
      ) {
        setDemoSeleccionada(dep);
      }
      setContextoDemoOverride(demoMatch.contexto);
    }
  }, [esDirectorBloqueado, establecimientoSesionId, colegiosReales, mesEscolar]);

  // Cargar resumen consolidado de Sostenedor / SLEP sincronizado con Mes Escolar 2026 y rol
  useEffect(() => {
    let cancelado = false;
    async function cargarRed() {
      setCargandoSostenedor(true);
      try {
        const res = await fetch(`/api/sostenedor/resumen?mes=${mesEscolar}`);
        if (!res.ok) throw new Error('API sostenedor no disponible');
        const json = (await res.json()) as ResumenSostenedor;
        if (!cancelado && json.resumen_red) {
          setResumenSostenedor(json);
        }
      } catch {
        if (!cancelado) {
          const cohorte = construirCohorteRedDemo(mesEscolar);
          const entradas =
            esDirectorBloqueado && establecimientoSesionId
              ? cohorte.filter((e) => e.contexto.perfil.id === establecimientoSesionId)
              : cohorte;
          const fallback = construirResumenSostenedor({
            entradas: entradas.length > 0 ? entradas : cohorte,
            catalogo: CATALOGO_NORMATIVO_CL_2026,
            mesEscolar,
            modoDatos: 'demo',
          });
          setResumenSostenedor(fallback);
        }
      } finally {
        if (!cancelado) setCargandoSostenedor(false);
      }
    }
    void cargarRed();
    return () => {
      cancelado = true;
    };
  }, [mesEscolar, colegiosReales.length, autenticado, rolSesion, establecimientoSesionId, esDirectorBloqueado]);

  const contextoActivo = useMemo<ContextoEvaluacionInstitucional>(() => {
    if (modoReal && contextoReal) {
      return { ...contextoReal, mes_escolar: mesEscolar };
    }
    if (contextoDemoOverride) {
      return { ...contextoDemoOverride, mes_escolar: mesEscolar };
    }
    return {
      ...DEMO_ESTABLECIMIENTOS[demoSeleccionada],
      mes_escolar: mesEscolar,
    };
  }, [modoReal, contextoReal, contextoDemoOverride, demoSeleccionada, mesEscolar]);

  const evaluacionActiva = useMemo(
    () => evaluarSaludInstitucional(contextoActivo, CATALOGO_NORMATIVO_CL_2026),
    [contextoActivo]
  );

  const manejarEstablecimientoCreado = (nuevoCtx: ContextoEvaluacionInstitucional) => {
    setColegiosReales((prev) => [
      {
        id: nuevoCtx.perfil.id,
        rbd: nuevoCtx.perfil.rbd,
        dv_rbd: nuevoCtx.perfil.dv_rbd,
        nombre: nuevoCtx.perfil.nombre,
        dependencia: nuevoCtx.perfil.dependencia,
      },
      ...prev.filter((c) => c.id !== nuevoCtx.perfil.id),
    ]);
    setColegioRealId(nuevoCtx.perfil.id);
    setContextoReal(nuevoCtx);
    setModoReal(true);
    setVista('tablero');
    notificar(`Establecimiento ${nuevoCtx.perfil.nombre} registrado en D1`);
  };

  const manejarAccionCreada = (accion: AccionPmeSnapshot) => {
    if (modoReal && contextoReal) {
      setContextoReal({
        ...contextoReal,
        acciones_pme: [...contextoReal.acciones_pme, accion],
      });
    } else {
      setContextoDemoOverride({
        ...contextoActivo,
        acciones_pme: [...contextoActivo.acciones_pme, accion],
      });
    }
    notificar(`Acción ${accion.codigo_accion} incorporada y KPIs recalculados`);
  };

  const manejarProtocoloCreado = (protocolo: ProtocoloReloj) => {
    if (modoReal && contextoReal) {
      setContextoReal({
        ...contextoReal,
        protocolos_activos: [protocolo, ...contextoReal.protocolos_activos],
      });
    } else {
      setContextoDemoOverride({
        ...contextoActivo,
        protocolos_activos: [protocolo, ...contextoActivo.protocolos_activos],
      });
    }
    notificar(`Protocolo ${protocolo.codigo_caso_anonimo} activado`);
  };

  const manejarEvidenciaCargada = (accionId: string, nivel: 1 | 2 | 3, titulo: string) => {
    const actualizar = (lista: AccionPmeSnapshot[]) =>
      lista.map((a) =>
        a.id === accionId
          ? {
              ...a,
              evidencia_nivel_maximo: Math.max(a.evidencia_nivel_maximo, nivel) as 0 | 1 | 2 | 3,
              evidencias_resumen: titulo,
            }
          : a
      );

    if (modoReal && contextoReal) {
      setContextoReal({ ...contextoReal, acciones_pme: actualizar(contextoReal.acciones_pme) });
    } else {
      setContextoDemoOverride({
        ...contextoActivo,
        acciones_pme: actualizar(contextoActivo.acciones_pme),
      });
    }
    notificar(`Evidencia Nivel ${nivel} validada; Concreción Real actualizada`);
  };

  const cerrarSesion = async () => {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setAutenticado(false);
    setRolSesion(null);
    setEmailSesion(null);
    setEstablecimientoSesionId(null);
    if (vista === 'administracion') {
      setVista('tablero');
    }
    notificar('Sesión directiva cerrada', 'info');
  };

  useEffect(() => {
    if (vista === 'administracion' && !(autenticado && rolSesion === 'SOSTENEDOR')) {
      setVista('tablero');
    }
  }, [vista, autenticado, rolSesion]);

  const dispararImpresion = (modo: ModoImpresion) => {
    setModoImpresion(modo);
    notificar(
      modo === 'dossier_cierre'
        ? 'Preparando Dossier de Cierre Anual (PDF A4)...'
        : 'Preparando Informe Ejecutivo (PDF A4)...',
      'info'
    );
    setTimeout(() => window.print(), 90);
  };

  const manejarSeleccionDesdeRed = (estab: EstablecimientoRedSnapshot) => {
    if (esDirectorBloqueado && establecimientoSesionId && estab.id !== establecimientoSesionId) {
      notificar(
        'Tu sesión de Director está acotada al establecimiento asignado. Cierra sesión para cambiar de colegio.',
        'info'
      );
      return;
    }
    if (estab.origen === 'd1') {
      setColegioRealId(estab.id);
      setModoReal(true);
    } else {
      setModoReal(false);
      const depDemo = (
        estab.perfil_demo_id === 'PARTICULAR_SUBVENCIONADO' ||
        estab.perfil_demo_id === 'PARTICULAR_PAGADO' ||
        estab.perfil_demo_id === 'MUNICIPAL_SLEP'
          ? estab.perfil_demo_id
          : estab.dependencia === 'PARTICULAR_SUBVENCIONADO' ||
              estab.dependencia === 'PARTICULAR_PAGADO'
            ? estab.dependencia
            : 'MUNICIPAL_SLEP'
      ) as DemoDependencia;
      setDemoSeleccionada(depDemo);
      // Si es el 4to establecimiento demo (Escuela Gabriela Mistral), cargar su contexto exacto
      const matchCohorte = construirCohorteRedDemo(mesEscolar).find(
        (c) => c.contexto.perfil.id === estab.id
      );
      if (matchCohorte) {
        setContextoDemoOverride(matchCohorte.contexto);
      }
    }
    setVista('tablero');
    notificar(`Tablero cambiado a ${estab.nombre} (RBD ${estab.rbd})`);
  };

  const navItems: {
    id: VistaActiva;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: string;
  }[] = [
    { id: 'tablero', label: 'Tablero Ejecutivo', icon: LayoutDashboard },
    { id: 'sostenedor', label: 'Red Sostenedor / SLEP', icon: Building2, badge: 'B2G' },
    { id: 'perfilador', label: 'Perfilador y Matriz SIE', icon: Scale },
    { id: 'pme_relojes', label: 'Concreción PME y Relojes', icon: ClipboardCheck },
    {
      id: 'auditoria_ia',
      label: 'Auditoría Documental IA',
      icon: Sparkles,
      badge:
        motorIaInfo.proveedor === 'groq'
          ? 'Groq'
          : motorIaInfo.proveedor === 'gemini'
            ? 'Gemini'
            : 'IA',
    },
    { id: 'cierre_anual', label: 'Cierre Anual y Recursos', icon: BarChart3, badge: 'Fase 3' },
    ...(autenticado && rolSesion === 'SOSTENEDOR'
      ? [{ id: 'administracion' as const, label: 'Administración y Bitácora', icon: Shield, badge: 'Admin' }]
      : []),
  ];

  const mesInfo = MESES_ESCOLARES.find((m) => m.valor === mesEscolar);

  return (
    <>
      <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] transition-colors duration-200 print:hidden">
        {/* Navegación Lateral Fija */}
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col overflow-y-auto border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-colors duration-200 lg:flex">
          <div className="flex items-center gap-2.5 border-b border-[var(--border-subtle)] px-5 py-4">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]">
              <Radar className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-[var(--text-primary)]">
                Radar GuaridaEduca
              </div>
              <div className="text-[11px] text-[var(--text-secondary)]">
                Gestión PME · SIE · Red B2G
              </div>
            </div>
          </div>

          <nav className="flex-1 space-y-1 p-3">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = vista === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setVista(item.id)}
                  className={`flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-left text-xs font-medium transition-colors duration-150 ${
                    active
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)] font-semibold'
                      : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </span>
                  {item.badge && (
                    <span className="shrink-0 whitespace-nowrap rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-text)]">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="space-y-2 border-t border-[var(--border-subtle)] p-4 text-[11px] text-[var(--text-secondary)]">
            <div className="flex items-center gap-1.5">
              <Server className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>
                Motor:{' '}
                <strong className="text-[var(--text-primary)]">
                  {origenMotor === 'api_pages' ? 'Hono + D1' : 'Determinístico Local'}
                </strong>
              </span>
            </div>
            {autenticado ? (
              <div className="space-y-1.5">
                {emailSesion && (
                  <div
                    className="truncate px-1 font-mono text-[10px] text-[var(--text-secondary)]"
                    title={emailSesion}
                  >
                    {emailSesion}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => void cerrarSesion()}
                  title="Cerrar sesión activa"
                  className="flex w-full items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/20"
                >
                  <span className="flex min-w-0 items-center gap-1.5 truncate">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      {rolSesion === 'DIRECTOR'
                        ? `Sesión Director · RBD ${estabDirectorAsignado?.rbd ?? contextoActivo.perfil.rbd}`
                        : 'Sesión Sostenedor · Red'}
                    </span>
                  </span>
                  <LogOut className="h-3.5 w-3.5 shrink-0" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setModalAuthAbierto(true)}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--accent-text)] hover:opacity-90"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Acceso Directivo (D1 / IA)
              </button>
            )}
          </div>
        </aside>

        {/* Contenido Principal */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Barra Superior */}
          <header
            className="sticky top-0 z-20 border-b border-[var(--border-subtle)] backdrop-blur-md transition-colors duration-200"
            style={{ backgroundColor: 'var(--header-bg)' }}
          >
            <div className="flex flex-col gap-3 px-4 py-3 sm:px-6 xl:flex-row xl:items-center xl:justify-between">
              {/* Modo Colegio Real vs Modo Demo */}
              <div className="flex flex-wrap items-center gap-2">
                {esDirectorBloqueado ? (
                  <div className="inline-flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 dark:border-amber-500/35 dark:bg-amber-500/10 dark:text-amber-200">
                    <Lock className="h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-300" />
                    <span>
                      Ámbito Director: RBD {estabDirectorAsignado?.rbd ?? contextoActivo.perfil.rbd} ·{' '}
                      {estabDirectorAsignado?.nombre ?? contextoActivo.perfil.nombre}
                    </span>
                  </div>
                ) : (
                  <>
                    {colegiosReales.length > 0 && (
                      <div className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 p-1 dark:border-emerald-500/35 dark:bg-emerald-500/10">
                        <button
                          type="button"
                          onClick={() => {
                            setModoReal(true);
                            if (!colegioRealId && colegiosReales[0]) {
                              setColegioRealId(colegiosReales[0].id);
                            }
                          }}
                          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold ${
                            modoReal
                              ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-[#0A0A0E]'
                              : 'text-emerald-800 dark:text-emerald-300'
                          }`}
                        >
                          <Building2 className="h-3.5 w-3.5" />
                          Colegio Real (D1)
                        </button>
                        {modoReal && (
                          <select
                            value={colegioRealId ?? ''}
                            onChange={(e) => setColegioRealId(e.target.value)}
                            className="rounded border border-emerald-300 bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)] dark:border-emerald-500/30 dark:bg-[#0A0A0E] dark:text-emerald-200"
                          >
                            {colegiosReales.map((c) => (
                              <option key={c.id} value={c.id}>
                                RBD {c.rbd}-{c.dv_rbd} · {c.nombre}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    )}

                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                      Demo:
                    </span>
                    {DEMO_TABS.map((tab) => {
                      const active = !modoReal && demoSeleccionada === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => {
                            setModoReal(false);
                            setDemoSeleccionada(tab.id);
                          }}
                          className={`rounded-lg border px-3 py-1.5 text-left transition-colors duration-150 ${
                            active
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <div className="text-xs font-semibold">{tab.label}</div>
                          <div className="text-[10px] opacity-80">{tab.sub}</div>
                        </button>
                      );
                    })}
                  </>
                )}
              </div>

              {/* Selector de Mes Escolar + Conmutador de Tema */}
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="radar-card flex flex-wrap items-center gap-3 rounded-lg border px-3.5 py-2 transition-colors duration-200">
                  <CalendarDays className="h-4 w-4 text-[var(--accent)]" />
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="mes-escolar"
                      className="text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Mes Escolar 2026:
                    </label>
                    <select
                      id="mes-escolar"
                      value={mesEscolar}
                      onChange={(e) => setMesEscolar(Number(e.target.value))}
                      className="rounded-md border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                    >
                      {MESES_ESCOLARES.map((m) => (
                        <option key={m.valor} value={m.valor}>
                          {m.etiqueta} (Mes {m.valor})
                        </option>
                      ))}
                    </select>
                  </div>
                  {mesInfo && (
                    <span className="hidden text-[11px] text-[var(--text-secondary)] sm:inline">
                      {mesInfo.hito}
                    </span>
                  )}
                </div>

                {/* Conmutador Modo Claro / Modo Oscuro */}
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={isDark ? 'Cambiar a Modo Claro' : 'Cambiar a Modo Oscuro'}
                  className="radar-card inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors duration-200 hover:border-[var(--accent)] hover:text-[var(--accent-text)]"
                >
                  {isDark ? (
                    <>
                      <Sun className="h-4 w-4 text-amber-400" />
                      <span>Modo Claro</span>
                    </>
                  ) : (
                    <>
                      <Moon className="h-4 w-4 text-[var(--accent)]" />
                      <span>Modo Oscuro</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Navegación móvil */}
            <div className="flex gap-1 overflow-x-auto border-t border-[var(--border-subtle)] px-4 py-2 lg:hidden">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = vista === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setVista(item.id)}
                    className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                      active
                        ? 'bg-[var(--accent)] text-[var(--accent-on)]'
                        : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {item.label}
                  </button>
                );
              })}
            </div>
          </header>

          {/* Área de Vistas */}
          <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
            {vista === 'tablero' && (
              <TableroEjecutivo
                contexto={contextoActivo}
                evaluacion={evaluacionActiva}
                onExportarPdf={() => dispararImpresion('informe_ejecutivo')}
                onAbrirNorma={abrirFichaNorma}
              />
            )}
            {vista === 'sostenedor' && (
              <ConsolaSostenedor
                resumen={resumenSostenedor}
                cargando={cargandoSostenedor}
                sesionDirectorEstablecimiento={
                  esDirectorBloqueado
                    ? {
                        rbd: estabDirectorAsignado?.rbd ?? contextoActivo.perfil.rbd,
                        nombre: estabDirectorAsignado?.nombre ?? contextoActivo.perfil.nombre,
                      }
                    : null
                }
                onSeleccionarEstablecimiento={manejarSeleccionDesdeRed}
                onAbrirNorma={abrirFichaNorma}
                onNotificar={notificar}
              />
            )}
            {vista === 'perfilador' && (
              <PerfiladorNormativo
                key={contextoActivo.perfil.id}
                perfilInicial={contextoActivo.perfil}
                catalogo={CATALOGO_NORMATIVO_CL_2026}
                busquedaInicial={busquedaMatrizInicial}
                onEstablecimientoCreado={manejarEstablecimientoCreado}
                onAbrirNorma={abrirFichaNorma}
              />
            )}
            {vista === 'pme_relojes' && (
              <PmeYRelojes
                contexto={contextoActivo}
                esColegioRealD1={modoReal}
                mesEscolar={mesEscolar}
                onCambiarMesEscolar={setMesEscolar}
                onAccionCreada={manejarAccionCreada}
                onProtocoloCreado={manejarProtocoloCreado}
                onAbrirNorma={abrirFichaNorma}
                onNotificar={notificar}
              />
            )}
            {vista === 'auditoria_ia' && (
              <AuditoriaDocumentalIA
                perfil={contextoActivo.perfil}
                motorIaInfo={motorIaInfo}
                resultadoActual={auditoriaIa}
                onResultadoCambio={setAuditoriaIa}
                onExportarPdf={() => dispararImpresion('informe_ejecutivo')}
                onRequiereLogin={() => setModalAuthAbierto(true)}
                onNotificar={notificar}
                onAbrirNorma={abrirFichaNorma}
              />
            )}
            {vista === 'cierre_anual' && (
              <CierreAnualPME
                contexto={contextoActivo}
                esColegioRealD1={modoReal}
                autenticado={autenticado}
                motorIaInfo={motorIaInfo}
                resumenCierre={resumenCierre}
                sintesisIa={sintesisCierreIa}
                onResumenActualizado={setResumenCierre}
                onSintesisActualizada={setSintesisCierreIa}
                onEvidenciaCargada={manejarEvidenciaCargada}
                onRequiereLogin={() => setModalAuthAbierto(true)}
                onExportarDossierPdf={() => dispararImpresion('dossier_cierre')}
                onNotificar={notificar}
              />
            )}
            {vista === 'administracion' && autenticado && rolSesion === 'SOSTENEDOR' && (
              <PanelAdministracion
                establecimientosDisponibles={establecimientosAcceso}
                onNotificar={notificar}
              />
            )}
          </main>
        </div>
      </div>

      {/* Modal de Acceso Directivo (HMAC Cookie HttpOnly con Roles) */}
      <ModalAccesoDirectivo
        abierto={modalAuthAbierto}
        modoFallbackLocal={modoFallbackLocal}
        establecimientosDisponibles={establecimientosAcceso}
        establecimientoPorDefectoId={contextoActivo.perfil.id}
        onCerrar={() => setModalAuthAbierto(false)}
        onAutenticado={(sesion) => {
          setAutenticado(true);
          setRolSesion(sesion.rol);
          setEmailSesion(sesion.email);
          setEstablecimientoSesionId(sesion.establecimiento_id);
          if (sesion.rol === 'DIRECTOR') {
            const match = establecimientosAcceso.find((e) => e.id === sesion.establecimiento_id);
            notificar(
              match
                ? `Sesión Director iniciada · RBD ${match.rbd} (${match.nombre})`
                : 'Sesión Director iniciada'
            );
          } else {
            notificar('Sesión Sostenedor / SLEP iniciada (Red Completa)');
          }
        }}
      />

      {/* Drawer Lateral de Ficha Legal SIE (oculto al imprimir) */}
      <DrawerNormaLegal
        norma={normaDrawer}
        onCerrar={() => setNormaDrawer(null)}
        onVerEnMatriz={verNormaEnMatriz}
      />

      {/* Notificaciones Toast (ocultas al imprimir) */}
      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />

      {/* Exportación Dual PDF (@media print en fondo blanco) */}
      {modoImpresion === 'informe_ejecutivo' ? (
        <InformeEjecutivoPrint
          contexto={contextoActivo}
          evaluacion={evaluacionActiva}
          auditoriaIa={auditoriaIa}
        />
      ) : (
        <DossierCierrePrint
          contexto={contextoActivo}
          evaluacion={evaluacionActiva}
          resumenCierre={resumenCierre}
          sintesisIa={sintesisCierreIa}
        />
      )}
    </>
  );
}

export default App;
