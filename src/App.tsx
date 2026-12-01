import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Building2,
  CalendarDays,
  ClipboardCheck,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Radar,
  Scale,
  Server,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type {
  AccionPmeSnapshot,
  ContextoEvaluacionInstitucional,
  Dependencia,
  ProtocoloReloj,
  ResumenCierreAnual,
  SintesisCierreAnualGemini,
} from './shared/contracts/radar-v2-contracts';
import { evaluarSaludInstitucional } from './shared/engine/evaluador-institucional';
import {
  CATALOGO_NORMATIVO_CL_2026,
  DEMO_ESTABLECIMIENTOS,
} from './shared/data/demo-establecimientos';
import { TableroEjecutivo } from './components/TableroEjecutivo';
import { PerfiladorNormativo } from './components/PerfiladorNormativo';
import { PmeYRelojes } from './components/PmeYRelojes';
import {
  AuditoriaDocumentalIA,
  type ResultadoAuditoriaUI,
} from './components/AuditoriaDocumentalIA';
import { CierreAnualPME } from './components/CierreAnualPME';
import { InformeEjecutivoPrint } from './components/InformeEjecutivoPrint';
import { DossierCierrePrint } from './components/DossierCierrePrint';
import { ModalAccesoDirectivo } from './components/ModalAccesoDirectivo';
import { MESES_ESCOLARES } from './components/formatters';

type VistaActiva = 'tablero' | 'perfilador' | 'pme_relojes' | 'auditoria_ia' | 'cierre_anual';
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
  const [modoImpresion, setModoImpresion] = useState<ModoImpresion>('informe_ejecutivo');

  // Estado de sesión directiva (HMAC cookie HttpOnly) y motor IA activo
  const [autenticado, setAutenticado] = useState(false);
  const [modoFallbackLocal, setModoFallbackLocal] = useState(true);
  const [modalAuthAbierto, setModalAuthAbierto] = useState(false);
  const [motorIaInfo, setMotorIaInfo] = useState<{
    proveedor: 'groq' | 'gemini' | 'ninguno';
    modelo: string | null;
  }>({ proveedor: 'ninguno', modelo: null });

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
      .then((json: { autenticado?: boolean; modo_fallback_local?: boolean } | null) => {
        if (json) {
          setAutenticado(Boolean(json.autenticado));
          setModoFallbackLocal(Boolean(json.modo_fallback_local));
        }
      })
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
  };

  const cerrarSesion = async () => {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setAutenticado(false);
  };

  const dispararImpresion = (modo: ModoImpresion) => {
    setModoImpresion(modo);
    setTimeout(() => window.print(), 60);
  };

  const navItems: {
    id: VistaActiva;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: string;
  }[] = [
    { id: 'tablero', label: 'Tablero Ejecutivo', icon: LayoutDashboard },
    { id: 'perfilador', label: 'Perfilador y Matriz SIE', icon: Scale },
    { id: 'pme_relojes', label: 'Concreción PME y Relojes', icon: ClipboardCheck },
    { id: 'auditoria_ia', label: 'Auditoría Documental IA', icon: Sparkles, badge: motorIaInfo.proveedor === 'groq' ? 'Groq' : motorIaInfo.proveedor === 'gemini' ? 'Gemini' : 'IA' },
    { id: 'cierre_anual', label: 'Cierre Anual y Recursos', icon: BarChart3, badge: 'Fase 3' },
  ];

  const mesInfo = MESES_ESCOLARES.find((m) => m.valor === mesEscolar);

  return (
    <>
      <div className="flex min-h-screen bg-[#0A0A0C] text-zinc-100 print:hidden">
        {/* Navegación Lateral */}
        <aside className="hidden w-64 shrink-0 flex-col border-r border-[#1E212E] bg-[#0F1117] lg:flex">
          <div className="flex items-center gap-2.5 border-b border-[#1E212E] px-5 py-4">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#b57edc]/35 bg-[#b57edc]/20 text-[#d3aef0]">
              <Radar className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-zinc-100">
                Radar GuaridaEduca
              </div>
              <div className="text-[11px] text-zinc-500">Fase 3 · Cierre PME · SIE</div>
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
                  className={`flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-left text-xs font-medium transition ${
                    active
                      ? 'border-[#b57edc]/35 bg-[#b57edc]/15 text-[#e2c6f7]'
                      : 'border-transparent text-zinc-400 hover:bg-[#161923] hover:text-zinc-200'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </span>
                  {item.badge && (
                    <span className="rounded bg-[#b57edc]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#d3aef0]">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="border-t border-[#1E212E] p-4 text-[11px] text-zinc-500 space-y-2">
            <div className="flex items-center gap-1.5 text-zinc-400">
              <Server className="h-3.5 w-3.5 text-[#b57edc]" />
              <span>
                Motor:{' '}
                <strong className="text-zinc-200">
                  {origenMotor === 'api_pages' ? 'Hono + D1' : 'Determinístico Local'}
                </strong>
              </span>
            </div>
            {autenticado ? (
              <button
                type="button"
                onClick={() => void cerrarSesion()}
                className="flex w-full items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/20"
              >
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5" /> Sesión Directiva Activa
                </span>
                <LogOut className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setModalAuthAbierto(true)}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#b57edc]/40 bg-[#b57edc]/15 px-2.5 py-1.5 text-[11px] font-semibold text-[#e2c6f7] hover:bg-[#b57edc]/25"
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
          <header className="sticky top-0 z-20 border-b border-[#1E212E] bg-[#0A0A0C]/90 backdrop-blur-md">
            <div className="flex flex-col gap-3 px-4 py-3 sm:px-6 xl:flex-row xl:items-center xl:justify-between">
              {/* Modo Colegio Real vs Modo Demo */}
              <div className="flex flex-wrap items-center gap-2">
                {colegiosReales.length > 0 && (
                  <div className="flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 p-1">
                    <button
                      type="button"
                      onClick={() => {
                        setModoReal(true);
                        if (!colegioRealId && colegiosReales[0]) {
                          setColegioRealId(colegiosReales[0].id);
                        }
                      }}
                      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold ${
                        modoReal ? 'bg-emerald-500 text-[#0A0A0C]' : 'text-emerald-300'
                      }`}
                    >
                      <Building2 className="h-3.5 w-3.5" />
                      Colegio Real (D1)
                    </button>
                    {modoReal && (
                      <select
                        value={colegioRealId ?? ''}
                        onChange={(e) => setColegioRealId(e.target.value)}
                        className="rounded bg-[#0A0A0C] px-2 py-1 text-xs text-emerald-200"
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

                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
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
                      className={`rounded-lg border px-3 py-1.5 text-left transition ${
                        active
                          ? 'border-[#b57edc] bg-[#b57edc]/15 text-purple-100'
                          : 'border-[#232634] bg-[#14161D] text-zinc-400 hover:border-zinc-600 hover:text-zinc-200'
                      }`}
                    >
                      <div className="text-xs font-semibold">{tab.label}</div>
                      <div className="text-[10px] text-zinc-400">{tab.sub}</div>
                    </button>
                  );
                })}
              </div>

              {/* Selector de Mes Escolar */}
              <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[#232634] bg-[#14161D] px-3.5 py-2">
                <CalendarDays className="h-4 w-4 text-[#b57edc]" />
                <div className="flex items-center gap-2">
                  <label htmlFor="mes-escolar" className="text-xs font-medium text-zinc-400">
                    Mes Escolar 2026:
                  </label>
                  <select
                    id="mes-escolar"
                    value={mesEscolar}
                    onChange={(e) => setMesEscolar(Number(e.target.value))}
                    className="rounded-md border border-[#2C3042] bg-[#0A0A0C] px-2.5 py-1 text-xs font-semibold text-zinc-100 focus:border-[#b57edc] focus:outline-none"
                  >
                    {MESES_ESCOLARES.map((m) => (
                      <option key={m.valor} value={m.valor}>
                        {m.etiqueta} (Mes {m.valor})
                      </option>
                    ))}
                  </select>
                </div>
                {mesInfo && (
                  <span className="hidden text-[11px] text-zinc-500 sm:inline">{mesInfo.hito}</span>
                )}
              </div>
            </div>

            {/* Navegación móvil */}
            <div className="flex gap-1 overflow-x-auto border-t border-[#1E212E] px-4 py-2 lg:hidden">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = vista === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setVista(item.id)}
                    className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                      active ? 'bg-[#b57edc] text-[#0A0A0C]' : 'bg-[#14161D] text-zinc-400'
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
              />
            )}
            {vista === 'perfilador' && (
              <PerfiladorNormativo
                key={contextoActivo.perfil.id}
                perfilInicial={contextoActivo.perfil}
                catalogo={CATALOGO_NORMATIVO_CL_2026}
                onEstablecimientoCreado={manejarEstablecimientoCreado}
              />
            )}
            {vista === 'pme_relojes' && (
              <PmeYRelojes
                contexto={contextoActivo}
                esColegioRealD1={modoReal}
                onAccionCreada={manejarAccionCreada}
                onProtocoloCreado={manejarProtocoloCreado}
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
              />
            )}
          </main>
        </div>
      </div>

      {/* Modal de Acceso Directivo (HMAC Cookie HttpOnly) */}
      <ModalAccesoDirectivo
        abierto={modalAuthAbierto}
        modoFallbackLocal={modoFallbackLocal}
        onCerrar={() => setModalAuthAbierto(false)}
        onAutenticado={() => setAutenticado(true)}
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
