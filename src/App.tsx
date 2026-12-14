import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Building2,
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  Compass,
  GitBranch,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Radar,
  Scale,
  Search,
  Server,
  Shield,
  ShieldCheck,
  Sparkles,
  Sun,
  X,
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
import { TableroEjecutivo, type LenteRol } from './components/TableroEjecutivo';
import type { ResultadoAuditoriaUI } from './components/AuditoriaDocumentalIA';
import { InformeEjecutivoPrint } from './components/InformeEjecutivoPrint';
import { DossierCierrePrint } from './components/DossierCierrePrint';
import {
  ModalAccesoDirectivo,
  type OpcionEstablecimientoAcceso,
} from './components/ModalAccesoDirectivo';
import { ToastContainer, type NotificarFn, type ToastItem } from './components/ToastContainer';
import {
  buscarNormaPorReferencia,
  DrawerNormaLegal,
} from './components/DrawerNormaLegal';
import { PaletaComandos } from './components/PaletaComandos';
import { TourDemoGuiado } from './components/TourDemoGuiado';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { RadarSkeleton } from './components/ui/EstadosVisuales';
import { MESES_ESCOLARES } from './components/formatters';
import {
  construirIndicePaletaComandos,
  type ItemComandoPaleta,
} from './utils/mapa-coherencia';

const PerfiladorNormativo = lazy(() =>
  import('./components/PerfiladorNormativo').then((m) => ({ default: m.PerfiladorNormativo }))
);
const PmeYRelojes = lazy(() =>
  import('./components/PmeYRelojes').then((m) => ({ default: m.PmeYRelojes }))
);
const AuditoriaDocumentalIA = lazy(() =>
  import('./components/AuditoriaDocumentalIA').then((m) => ({ default: m.AuditoriaDocumentalIA }))
);
const CierreAnualPME = lazy(() =>
  import('./components/CierreAnualPME').then((m) => ({ default: m.CierreAnualPME }))
);
const ConsolaSostenedor = lazy(() =>
  import('./components/ConsolaSostenedor').then((m) => ({ default: m.ConsolaSostenedor }))
);
const PanelAdministracion = lazy(() =>
  import('./components/PanelAdministracion').then((m) => ({ default: m.PanelAdministracion }))
);
const MapaCoherenciaInteractivo = lazy(() =>
  import('./components/MapaCoherenciaInteractivo').then((m) => ({
    default: m.MapaCoherenciaInteractivo,
  }))
);
const SimulacroFiscalizacion = lazy(() =>
  import('./components/SimulacroFiscalizacion').then((m) => ({
    default: m.SimulacroFiscalizacion,
  }))
);

type VistaActiva =
  | 'tablero'
  | 'sostenedor'
  | 'perfilador'
  | 'mapa_coherencia'
  | 'simulacro_sie'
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
  const [paletaAbierta, setPaletaAbierta] = useState(false);
  const [tourAbierto, setTourAbierto] = useState(false);
  const [accionPmeDestacadaId, setAccionPmeDestacadaId] = useState<string | null>(null);
  const [lenteExterno, setLenteExterno] = useState<{ rol: LenteRol; seq: number } | null>(null);
  const [abrirSimuladorSignal, setAbrirSimuladorSignal] = useState(0);
  const [sidebarColapsado, setSidebarColapsado] = useState<boolean>(() => {
    try {
      return localStorage.getItem('radar_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [menuMovilAbierto, setMenuMovilAbierto] = useState(false);

  const toggleSidebar = () => {
    setSidebarColapsado((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('radar_sidebar_collapsed', String(next));
      } catch {
        // ignorar si localStorage no está disponible
      }
      return next;
    });
  };

  const notificar: NotificarFn = (mensaje, tipo = 'success', opciones) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const duracion = opciones?.duracionMs ?? (opciones?.accion ? 5000 : 3400);
    setToasts((prev) => [...prev.slice(-3), { id, mensaje, tipo, accion: opciones?.accion }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, duracion);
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

  type NavItem = {
    id: VistaActiva;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: string;
  };

  type NavGroup = {
    titulo: string;
    items: NavItem[];
  };

  const rawNavGroups: NavGroup[] = [
    {
      titulo: 'Gestión y Red',
      items: [
        { id: 'tablero', label: 'Tablero Ejecutivo', icon: LayoutDashboard },
        { id: 'sostenedor', label: 'Red Sostenedor / SLEP', icon: Building2, badge: 'B2G' },
        { id: 'perfilador', label: 'Perfilador y Matriz SIE', icon: Scale },
      ],
    },
    {
      titulo: 'Operación e IA',
      items: [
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
        {
          id: 'mapa_coherencia',
          label: 'Mapa de Coherencia',
          icon: GitBranch,
          badge: 'Trazabilidad',
        },
        {
          id: 'simulacro_sie',
          label: 'Simulacro SIE',
          icon: ClipboardList,
          badge: 'Visita',
        },
        { id: 'pme_relojes', label: 'Concreción PME y Relojes', icon: ClipboardCheck },
        { id: 'cierre_anual', label: 'Cierre Anual y Recursos', icon: BarChart3, badge: 'Fase 3' },
      ],
    },
    ...(autenticado && rolSesion === 'SOSTENEDOR'
      ? [
          {
            titulo: 'Administración',
            items: [
              {
                id: 'administracion' as const,
                label: 'Administración y Bitácora',
                icon: Shield,
                badge: 'Admin',
              },
            ],
          },
        ]
      : []),
  ];
  const navGroups = rawNavGroups.filter((g) => g.items.length > 0);

  const vistaActualMeta = useMemo(() => {
    for (const g of navGroups) {
      const match = g.items.find((i) => i.id === vista);
      if (match) return { grupo: g.titulo, titulo: match.label };
    }
    return { grupo: 'Gestión y Red', titulo: 'Tablero Ejecutivo' };
  }, [navGroups, vista]);

  const selectorContextoValor = modoReal && colegioRealId ? `d1:${colegioRealId}` : `demo:${demoSeleccionada}`;

  const manejarCambioContextoHeader = (val: string) => {
    if (val.startsWith('d1:')) {
      const id = val.slice(3);
      setColegioRealId(id);
      setModoReal(true);
    } else if (val.startsWith('demo:')) {
      const dep = val.slice(5) as DemoDependencia;
      setModoReal(false);
      setDemoSeleccionada(dep);
    }
  };

  const mesInfo = MESES_ESCOLARES.find((m) => m.valor === mesEscolar);

  const irAAccionPme = (accionId: string) => {
    setAccionPmeDestacadaId(accionId);
    setVista('pme_relojes');
  };

  const itemsPaleta = useMemo<ItemComandoPaleta[]>(() => {
    const accionesRapidas: ItemComandoPaleta[] = [
      {
        id: 'cmd:vista:tablero',
        categoria: 'ACCION_RAPIDA',
        titulo: 'Ir a Tablero Ejecutivo',
        subtitulo: 'Vista principal de cumplimiento SIE, Radar PME y alertas',
        badge: 'Vista',
        keywords: ['tablero', 'inicio', 'dashboard', 'resumen', 'kpi'],
        referenciaId: 'vista:tablero',
      },
      {
        id: 'cmd:vista:mapa_coherencia',
        categoria: 'ACCION_RAPIDA',
        titulo: 'Ir a Mapa Interactivo de Coherencia',
        subtitulo: 'Trazabilidad visual Norma Legal ↔ Nivel N0–N3 ↔ Acción PME ↔ Respaldo',
        badge: 'Vista',
        keywords: ['mapa', 'coherencia', 'trazabilidad', 'eslabones', 'rotos'],
        referenciaId: 'vista:mapa_coherencia',
      },
      {
        id: 'cmd:vista:simulacro_sie',
        categoria: 'ACCION_RAPIDA',
        titulo: 'Ir a Simulacro de Fiscalización SIE',
        subtitulo: 'Recorrido guiado previo a visita de Superintendencia con índice de preparación',
        badge: 'Vista',
        keywords: ['simulacro', 'fiscalizacion', 'visita', 'sie', 'carpeta', 'checklist'],
        referenciaId: 'vista:simulacro_sie',
      },
      {
        id: 'cmd:vista:sostenedor',
        categoria: 'ACCION_RAPIDA',
        titulo: 'Ir a Red Sostenedor / SLEP',
        subtitulo: 'Consola consolidada de establecimientos y brechas sistémicas',
        badge: 'Vista',
        keywords: ['sostenedor', 'slep', 'red', 'establecimientos', 'b2g'],
        referenciaId: 'vista:sostenedor',
      },
      {
        id: 'cmd:vista:perfilador',
        categoria: 'ACCION_RAPIDA',
        titulo: 'Ir a Perfilador y Matriz SIE',
        subtitulo: 'Catálogo de 26 obligaciones normativas y perfilamiento institucional',
        badge: 'Vista',
        keywords: ['perfilador', 'matriz', 'sie', 'normas', 'catalogo'],
        referenciaId: 'vista:perfilador',
      },
      {
        id: 'cmd:vista:pme_relojes',
        categoria: 'ACCION_RAPIDA',
        titulo: 'Ir a Concreción PME y Relojes',
        subtitulo: 'Acciones PME, niveles N0–N3 y vencimientos legales por mes',
        badge: 'Vista',
        keywords: ['pme', 'relojes', 'acciones', 'evidencia', 'plazos'],
        referenciaId: 'vista:pme_relojes',
      },
      {
        id: 'cmd:vista:auditoria_ia',
        categoria: 'ACCION_RAPIDA',
        titulo: 'Ir a Auditoría Documental IA',
        subtitulo: 'Cruce normativo inteligente de PEI, RICE, D.67 y PME',
        badge: 'Vista',
        keywords: ['auditoria', 'ia', 'pdf', 'pei', 'rice', 'd67'],
        referenciaId: 'vista:auditoria_ia',
      },
      {
        id: 'cmd:vista:cierre_anual',
        categoria: 'ACCION_RAPIDA',
        titulo: 'Ir a Cierre Anual y Recursos',
        subtitulo: 'Rendición SIE, ejecución SEP/PIE y dossier de cierre',
        badge: 'Vista',
        keywords: ['cierre', 'anual', 'recursos', 'sep', 'pie', 'rendicion'],
        referenciaId: 'vista:cierre_anual',
      },
      {
        id: 'cmd:simulador',
        categoria: 'ACCION_RAPIDA',
        titulo: 'Abrir Simulador Interactivo What-If',
        subtitulo: 'Proyectar reducción de UTM y alza de cumplimiento SIE en memoria',
        badge: 'Simulador',
        keywords: ['simulador', 'what-if', 'proyeccion', 'escenario', 'utm'],
        referenciaId: 'accion:simulador',
      },
      {
        id: 'cmd:tema',
        categoria: 'ACCION_RAPIDA',
        titulo: isDark ? 'Cambiar a Modo Claro' : 'Cambiar a Modo Oscuro',
        subtitulo: 'Alterna la apariencia visual WCAG AA de Radar Inclusivo',
        badge: 'Tema',
        keywords: ['tema', 'modo', 'claro', 'oscuro', 'dark', 'light'],
        referenciaId: 'accion:tema',
      },
      {
        id: 'cmd:lente:SOSTENEDOR',
        categoria: 'ACCION_RAPIDA',
        titulo: 'Cambiar Lente por Rol: Sostenedor',
        subtitulo: 'Prioriza exposición UTM, cumplimiento SIE y finanzas',
        badge: 'Lente',
        keywords: ['lente', 'rol', 'sostenedor', 'finanzas', 'utm'],
        referenciaId: 'lente:SOSTENEDOR',
      },
      {
        id: 'cmd:lente:DIRECTOR',
        categoria: 'ACCION_RAPIDA',
        titulo: 'Cambiar Lente por Rol: Director',
        subtitulo: 'Prioriza brechas críticas y protocolos activos',
        badge: 'Lente',
        keywords: ['lente', 'rol', 'director', 'direccion', 'protocolos'],
        referenciaId: 'lente:DIRECTOR',
      },
      {
        id: 'cmd:lente:UTP_PIE',
        categoria: 'ACCION_RAPIDA',
        titulo: 'Cambiar Lente por Rol: UTP / PIE',
        subtitulo: 'Prioriza concreción real PME y niveles de evidencia N0–N3',
        badge: 'Lente',
        keywords: ['lente', 'rol', 'utp', 'pie', 'pedagogica', 'inclusion'],
        referenciaId: 'lente:UTP_PIE',
      },
      {
        id: 'cmd:imprimir',
        categoria: 'ACCION_RAPIDA',
        titulo: 'Imprimir Informe Ejecutivo (PDF)',
        subtitulo: 'Abre la vista imprimible oficial con datos reales vigentes',
        badge: 'PDF',
        keywords: ['imprimir', 'pdf', 'exportar', 'informe', 'reporte'],
        referenciaId: 'accion:imprimir',
      },
    ];

    return construirIndicePaletaComandos(
      contextoActivo,
      CATALOGO_NORMATIVO_CL_2026,
      accionesRapidas
    );
  }, [contextoActivo, isDark]);

  const ejecutarComandoPaleta = (item: ItemComandoPaleta) => {
    if (item.categoria === 'NORMA') {
      abrirFichaNorma(item.referenciaId);
      return;
    }

    if (item.categoria === 'ACCION_PME') {
      irAAccionPme(item.referenciaId);
      return;
    }

    const ref = item.referenciaId;
    if (ref.startsWith('vista:')) {
      const destino = ref.slice(6) as VistaActiva;
      setVista(destino);
    } else if (ref === 'accion:tema') {
      toggleTheme();
    } else if (ref === 'accion:simulador') {
      setVista('tablero');
      setAbrirSimuladorSignal((s) => s + 1);
    } else if (ref === 'accion:imprimir') {
      dispararImpresion('informe_ejecutivo');
    } else if (ref.startsWith('lente:')) {
      const rol = ref.slice(6) as LenteRol;
      setVista('tablero');
      setLenteExterno({ rol, seq: Date.now() });
    }
  };

  return (
    <>
      <div className="flex min-h-screen overflow-x-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)] transition-colors duration-200 print:hidden">
        {/* Navegación Lateral Fija y Colapsable (Escritorio) */}
        <aside
          className={`sticky top-0 hidden h-screen shrink-0 flex-col overflow-x-hidden overflow-y-auto border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-[width,background-color] duration-200 lg:flex ${
            sidebarColapsado ? 'w-20' : 'w-64'
          }`}
        >
          {/* Marca y botón colapsar/expandir */}
          <div
            className={`flex items-center border-b border-[var(--border-subtle)] py-3.5 ${
              sidebarColapsado ? 'flex-col gap-2 px-2' : 'justify-between gap-2 px-4'
            }`}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]">
                <Radar className="h-5 w-5" />
              </div>
              {!sidebarColapsado && (
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold tracking-tight text-[var(--text-primary)]">
                    Radar Inclusivo
                  </div>
                  <div className="truncate text-[10.5px] text-[var(--text-secondary)]">
                    por GuaridaEduca · SIE y PME
                  </div>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={sidebarColapsado ? 'Expandir menú lateral' : 'Colapsar menú lateral'}
              title={sidebarColapsado ? 'Expandir menú lateral' : 'Colapsar menú lateral'}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-transparent text-[var(--text-secondary)] transition hover:border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              {sidebarColapsado ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          </div>

          {/* Grupos de Navegación */}
          <nav className={`flex-1 space-y-4 py-3 ${sidebarColapsado ? 'px-2' : 'px-3'}`}>
            {navGroups.map((grupo) => (
              <div key={grupo.titulo} className="space-y-1">
                {!sidebarColapsado ? (
                  <div className="radar-meta-label px-2.5 pb-1">{grupo.titulo}</div>
                ) : (
                  <div
                    className="mx-auto my-1 h-px w-8 bg-[var(--border-subtle)]"
                    aria-hidden="true"
                  />
                )}
                {grupo.items.map((item) => {
                  const Icon = item.icon;
                  const active = vista === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setVista(item.id)}
                      title={item.label}
                      aria-label={item.label}
                      className={`group relative flex w-full items-center rounded-lg border text-xs transition-colors duration-150 ${
                        sidebarColapsado
                          ? 'justify-center px-2 py-2.5'
                          : 'justify-between px-3 py-2 text-left'
                      } ${
                        active
                          ? sidebarColapsado
                            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)] font-semibold'
                            : 'border-[var(--accent-border)] border-l-[3px] border-l-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-text)] font-semibold'
                          : 'border-transparent font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Icon className="h-4 w-4 shrink-0" />
                        {!sidebarColapsado && <span className="truncate">{item.label}</span>}
                      </span>
                      {!sidebarColapsado && item.badge && (
                        <span className="shrink-0 whitespace-nowrap rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-text)]">
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          {/* Pie del Sidebar: Motor + Sesión */}
          <div
            className={`space-y-2 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)] ${
              sidebarColapsado ? 'p-2.5' : 'p-3.5'
            }`}
          >
            {!sidebarColapsado && (
              <div className="flex items-center gap-1.5 px-0.5">
                <Server className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" />
                <span className="truncate">
                  Motor:{' '}
                  <strong className="text-[var(--text-primary)]">
                    {origenMotor === 'api_pages' ? 'Hono + D1' : 'Determinístico Local'}
                  </strong>
                </span>
              </div>
            )}

            {autenticado ? (
              <div className="space-y-1.5">
                {!sidebarColapsado && emailSesion && (
                  <div
                    className="truncate px-0.5 font-mono text-[10px] text-[var(--text-secondary)]"
                    title={emailSesion}
                  >
                    {emailSesion}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => void cerrarSesion()}
                  title={
                    rolSesion === 'DIRECTOR'
                      ? `Cerrar sesión Director · RBD ${estabDirectorAsignado?.rbd ?? contextoActivo.perfil.rbd}`
                      : 'Cerrar sesión Sostenedor · Red'
                  }
                  aria-label="Cerrar sesión activa"
                  className={`flex w-full items-center rounded-lg border text-[11px] font-semibold transition ${
                    sidebarColapsado
                      ? 'justify-center p-2'
                      : 'justify-between gap-2 px-2.5 py-1.5'
                  }`}
                  style={{
                    backgroundColor: 'var(--status-ok-bg)',
                    borderColor: 'var(--status-ok-border)',
                    color: 'var(--status-ok)',
                  }}
                >
                  {sidebarColapsado ? (
                    <LogOut className="h-4 w-4 shrink-0" />
                  ) : (
                    <>
                      <span className="flex min-w-0 items-center gap-1.5 truncate">
                        <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">
                          {rolSesion === 'DIRECTOR'
                            ? `Sesión Director · RBD ${estabDirectorAsignado?.rbd ?? contextoActivo.perfil.rbd}`
                            : 'Sesión Sostenedor · Red'}
                        </span>
                      </span>
                      <LogOut className="h-3.5 w-3.5 shrink-0" />
                    </>
                  )}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setModalAuthAbierto(true)}
                title="Acceso Directivo (D1 / IA)"
                aria-label="Acceso Directivo (D1 / IA)"
                className={`flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[11px] font-semibold text-[var(--accent-text)] transition hover:opacity-90 ${
                  sidebarColapsado ? 'p-2' : 'px-2.5 py-1.5'
                }`}
              >
                <KeyRound className="h-3.5 w-3.5 shrink-0" />
                {!sidebarColapsado && <span className="truncate">Acceso Directivo (D1 / IA)</span>}
              </button>
            )}
          </div>
        </aside>

        {/* Cajón de Navegación Móvil (< lg) */}
        {menuMovilAbierto && (
          <div className="fixed inset-0 z-40 flex lg:hidden print:hidden">
            <div
              className="radar-animate-backdrop fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
              onClick={() => setMenuMovilAbierto(false)}
              aria-hidden="true"
            />
            <div className="radar-animate-drawer-left relative z-10 flex h-full w-72 max-w-[82vw] flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]">
                    <Radar className="h-4 w-4" />
                  </div>
                  <span className="text-sm font-bold text-[var(--text-primary)]">
                    Radar Inclusivo
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMenuMovilAbierto(false)}
                  aria-label="Cerrar menú"
                  className="rounded-md p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav className="flex-1 space-y-4 overflow-y-auto p-3">
                {navGroups.map((grupo) => (
                  <div key={grupo.titulo} className="space-y-1">
                    <div className="radar-meta-label px-2.5 pb-1">{grupo.titulo}</div>
                    {grupo.items.map((item) => {
                      const Icon = item.icon;
                      const active = vista === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setVista(item.id);
                            setMenuMovilAbierto(false);
                          }}
                          className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition ${
                            active
                              ? 'border-[var(--accent-border)] border-l-[3px] border-l-[var(--accent-primary)] bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]'
                              : 'border-transparent font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <Icon className="h-4 w-4 shrink-0" />
                            <span>{item.label}</span>
                          </span>
                          {item.badge && (
                            <span className="rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-text)]">
                              {item.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </nav>
              <div className="border-t border-[var(--border-subtle)] p-3">
                {autenticado ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuMovilAbierto(false);
                      void cerrarSesion();
                    }}
                    className="flex w-full items-center justify-between rounded-lg border px-3 py-2 text-xs font-semibold"
                    style={{
                      backgroundColor: 'var(--status-ok-bg)',
                      borderColor: 'var(--status-ok-border)',
                      color: 'var(--status-ok)',
                    }}
                  >
                    <span className="truncate">
                      {rolSesion === 'DIRECTOR'
                        ? `Director · RBD ${estabDirectorAsignado?.rbd ?? contextoActivo.perfil.rbd}`
                        : 'Sostenedor · Red'}
                    </span>
                    <LogOut className="h-3.5 w-3.5 shrink-0" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuMovilAbierto(false);
                      setModalAuthAbierto(true);
                    }}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-2 text-xs font-semibold text-[var(--accent-text)]"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    Acceso Directivo (D1 / IA)
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Contenido Principal */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Barra Superior Contextual (Sticky, limpia y compacta) */}
          <header
            className="sticky top-0 z-20 border-b border-[var(--border-subtle)] backdrop-blur-md transition-colors duration-200 print:hidden"
            style={{ backgroundColor: 'var(--header-bg)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
              {/* Izquierda: Menú hamburguesa (< lg) + Breadcrumb / Título contextual */}
              <div className="flex min-w-0 items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setMenuMovilAbierto(true)}
                  aria-label="Abrir menú de navegación"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent-primary)] lg:hidden"
                >
                  <Menu className="h-4 w-4" />
                </button>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                    <span className="radar-meta-label">{vistaActualMeta.grupo}</span>
                    <span aria-hidden="true">/</span>
                    <span className="truncate font-semibold text-[var(--text-primary)]">
                      {vistaActualMeta.titulo}
                    </span>
                  </div>
                </div>
              </div>

              {/* Derecha: Selector Establecimiento compacto + Mes Escolar + Tema + Badge Estado */}
              <div className="flex flex-wrap items-center gap-2">
                {esDirectorBloqueado ? (
                  <div className="radar-badge radar-badge-warn rounded-lg px-2.5 py-1.5 text-xs">
                    <Lock className="h-3.5 w-3.5 shrink-0" />
                    <span className="max-w-[220px] truncate">
                      RBD {estabDirectorAsignado?.rbd ?? contextoActivo.perfil.rbd} ·{' '}
                      {estabDirectorAsignado?.nombre ?? contextoActivo.perfil.nombre}
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <Building2 className="hidden h-3.5 w-3.5 text-[var(--accent-primary)] sm:inline" />
                    <select
                      aria-label="Seleccionar establecimiento o perfil demo"
                      value={selectorContextoValor}
                      onChange={(e) => manejarCambioContextoHeader(e.target.value)}
                      className="radar-input max-w-[230px] truncate px-2.5 py-1.5 text-xs font-medium"
                    >
                      {colegiosReales.length > 0 && (
                        <optgroup label="Colegios Reales (D1)">
                          {colegiosReales.map((c) => (
                            <option key={c.id} value={`d1:${c.id}`}>
                              RBD {c.rbd}-{c.dv_rbd} · {c.nombre}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      <optgroup label="Establecimientos Demo">
                        {DEMO_TABS.map((tab) => (
                          <option key={tab.id} value={`demo:${tab.id}`}>
                            Demo · {tab.label}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                  </div>
                )}

                {/* Selector compacto de Mes Escolar 2026 */}
                <div
                  className="flex items-center gap-1.5"
                  title={mesInfo ? `${mesInfo.etiqueta}: ${mesInfo.hito}` : 'Mes Escolar 2026'}
                >
                  <CalendarDays className="hidden h-3.5 w-3.5 text-[var(--accent-primary)] sm:inline" />
                  <select
                    id="mes-escolar"
                    aria-label="Mes Escolar 2026"
                    value={mesEscolar}
                    onChange={(e) => setMesEscolar(Number(e.target.value))}
                    className="radar-input px-2.5 py-1.5 text-xs font-semibold tabular-nums"
                  >
                    {MESES_ESCOLARES.map((m) => (
                      <option key={m.valor} value={m.valor}>
                        {m.etiqueta} (Mes {m.valor})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Badge de estado Sesión / Demo */}
                <span
                  className={`radar-badge hidden px-2.5 py-1 text-[11px] xl:inline-flex ${
                    autenticado ? 'radar-badge-ok' : 'radar-badge-accent'
                  }`}
                >
                  {autenticado
                    ? rolSesion === 'DIRECTOR'
                      ? `Director · RBD ${estabDirectorAsignado?.rbd ?? contextoActivo.perfil.rbd}`
                      : 'Sostenedor · Red'
                    : 'Modo Demo'}
                </span>

                {/* Botón Recorrido Rápido (Tour de 4 pasos, print:hidden) */}
                <button
                  type="button"
                  onClick={() => setTourAbierto(true)}
                  aria-label="Abrir recorrido rápido de 4 pasos"
                  title="Recorrido rápido por las funciones clave"
                  className="radar-card inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors duration-150 hover:border-[var(--accent-teal)] hover:text-[var(--text-primary)] print:hidden"
                >
                  <Compass className="h-3.5 w-3.5 text-[var(--accent-teal)]" />
                  <span className="hidden xl:inline">Recorrido rápido</span>
                </button>

                {/* Botón Paleta de Comandos (Ctrl + K) */}
                <button
                  type="button"
                  onClick={() => setPaletaAbierta(true)}
                  aria-label="Abrir paleta de comandos (Ctrl+K)"
                  title="Buscar normas, acciones PME o comandos (Ctrl+K)"
                  className="radar-card inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors duration-150 hover:border-[var(--accent-primary)] hover:text-[var(--text-primary)] print:hidden"
                >
                  <Search className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                  <span className="hidden md:inline">Buscar</span>
                  <kbd className="hidden rounded border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-secondary)] sm:inline">
                    Ctrl+K
                  </kbd>
                </button>

                {/* Conmutador Modo Claro / Modo Oscuro */}
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={isDark ? 'Cambiar a Modo Claro' : 'Cambiar a Modo Oscuro'}
                  title={isDark ? 'Cambiar a Modo Claro' : 'Cambiar a Modo Oscuro'}
                  className="radar-card inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors duration-200 hover:border-[var(--accent-primary)] hover:text-[var(--accent-text)]"
                >
                  {isDark ? (
                    <>
                      <Sun className="h-3.5 w-3.5 text-amber-400" />
                      <span className="hidden sm:inline">Claro</span>
                    </>
                  ) : (
                    <>
                      <Moon className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                      <span className="hidden sm:inline">Oscuro</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </header>

          {/* Área de Vistas */}
          <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6 lg:px-8">
            <ErrorBoundary key={vista} vistaNombre={vistaActualMeta.titulo}>
              <Suspense
                fallback={
                  <RadarSkeleton
                    variant="kpi-grid"
                    label={`Cargando módulo ${vistaActualMeta.titulo}...`}
                  />
                }
              >
                {vista === 'tablero' && (
                  <TableroEjecutivo
                    contexto={contextoActivo}
                    evaluacion={evaluacionActiva}
                    onExportarPdf={() => dispararImpresion('informe_ejecutivo')}
                    onAbrirNorma={abrirFichaNorma}
                    onNavegarVista={(destino) => setVista(destino)}
                    lenteExterno={lenteExterno}
                    abrirSimuladorSignal={abrirSimuladorSignal}
                  />
                )}
            {vista === 'mapa_coherencia' && (
              <MapaCoherenciaInteractivo
                contexto={contextoActivo}
                evaluacion={evaluacionActiva}
                catalogo={CATALOGO_NORMATIVO_CL_2026}
                onAbrirNorma={abrirFichaNorma}
                onIrAccionPme={irAAccionPme}
              />
            )}
            {vista === 'simulacro_sie' && (
              <SimulacroFiscalizacion
                contexto={contextoActivo}
                evaluacion={evaluacionActiva}
                catalogo={CATALOGO_NORMATIVO_CL_2026}
                onAbrirNorma={abrirFichaNorma}
                onNotificar={notificar}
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
                autenticado={autenticado}
                mesEscolar={mesEscolar}
                onCambiarMesEscolar={setMesEscolar}
                onAccionCreada={manejarAccionCreada}
                onProtocoloCreado={manejarProtocoloCreado}
                onAbrirNorma={abrirFichaNorma}
                onNotificar={notificar}
                accionDestacadaId={accionPmeDestacadaId}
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
              </Suspense>
            </ErrorBoundary>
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

      {/* Tour Interactivo Opcional de 4 Pasos (oculto al imprimir) */}
      <TourDemoGuiado
        abierto={tourAbierto}
        onCerrar={() => setTourAbierto(false)}
        onNavegarVista={(destino) => setVista(destino)}
      />

      {/* Paleta de Comandos Global Ctrl + K (oculta al imprimir) */}
      <PaletaComandos
        abierta={paletaAbierta}
        items={itemsPaleta}
        onCerrar={() => setPaletaAbierta(false)}
        onAlternar={() => setPaletaAbierta((prev) => !prev)}
        onEjecutar={ejecutarComandoPaleta}
      />

      {/* Drawer Lateral de Ficha Legal SIE (oculto al imprimir) */}
      <DrawerNormaLegal
        norma={normaDrawer}
        establecimientoId={contextoActivo.perfil.id}
        autenticado={autenticado}
        onCerrar={() => setNormaDrawer(null)}
        onVerEnMatriz={verNormaEnMatriz}
        onNotificar={notificar}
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
