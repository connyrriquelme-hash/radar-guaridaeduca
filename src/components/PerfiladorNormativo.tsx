import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Building2, Loader2, Lock, Plus, Scale, Search, SlidersHorizontal, X } from 'lucide-react';
import {
  PerfilEstablecimientoSchema,
  type ContextoEvaluacionInstitucional,
  type Dependencia,
  type ObligacionNormativa,
  type PerfilEstablecimiento,
  type SeveridadSie,
} from '../shared/contracts/radar-v2-contracts';
import { filtrarMatrizNormativa } from '../shared/engine/evaluador-institucional';
import { UTM_REFERENCIA_CL_2026 } from '../shared/data/demo-establecimientos';
import {
  CARGO_LABELS,
  DEPENDENCIA_LABELS,
  SEVERIDAD_SIE_STYLES,
  formatClp,
} from './formatters';

interface PerfiladorNormativoProps {
  perfilInicial: PerfilEstablecimiento;
  catalogo: ObligacionNormativa[];
  busquedaInicial?: string;
  onEstablecimientoCreado: (contextoNuevo: ContextoEvaluacionInstitucional) => void;
  onAbrirNorma?: (referencia: string) => void;
}

export function PerfiladorNormativo({
  perfilInicial,
  catalogo,
  busquedaInicial = '',
  onEstablecimientoCreado,
  onAbrirNorma,
}: PerfiladorNormativoProps) {
  const [perfil, setPerfil] = useState<PerfilEstablecimiento>(perfilInicial);
  const [busqueda, setBusqueda] = useState(busquedaInicial);

  useEffect(() => {
    if (busquedaInicial) {
      setBusqueda(busquedaInicial);
    }
  }, [busquedaInicial]);
  const [severidadFiltro, setSeveridadFiltro] = useState<'TODAS' | SeveridadSie>('TODAS');
  const [modalAbierto, setModalAbierto] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [errorRegistro, setErrorRegistro] = useState<string | null>(null);

  const [formRbd, setFormRbd] = useState('19842');
  const [formDv, setFormDv] = useState('5');
  const [formNombre, setFormNombre] = useState('Colegio Nuevo Horizonte');
  const [formRutSost, setFormRutSost] = useState('65.123.450-6');
  const [formNombreSost, setFormNombreSost] = useState('Fundación Educacional Nuevo Horizonte');
  const [formComuna, setFormComuna] = useState('Providencia');
  const [formRegion, setFormRegion] = useState('Metropolitana');
  const [formMatricula, setFormMatricula] = useState('620');

  const registrarEstablecimientoEnD1 = async () => {
    setErrorRegistro(null);
    const payload: PerfilEstablecimiento = {
      ...perfil,
      id: `estab-${Date.now()}`,
      rbd: Number(formRbd),
      dv_rbd: formDv.trim().toUpperCase(),
      nombre: formNombre.trim(),
      rut_sostenedor: formRutSost.trim(),
      nombre_sostenedor: formNombreSost.trim(),
      comuna: formComuna.trim(),
      region: formRegion.trim(),
      matricula_actual: Number(formMatricula) || 0,
    };

    const parsed = PerfilEstablecimientoSchema.safeParse(payload);
    if (!parsed.success) {
      const firstErr = Object.values(parsed.error.flatten().fieldErrors).flat()[0];
      setErrorRegistro(firstErr ?? 'Verifica los datos (RUT sostenedor Módulo 11, RBD numérico y campos requeridos).');
      return;
    }

    setGuardando(true);
    try {
      const res = await fetch('/api/establecimientos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        contexto?: ContextoEvaluacionInstitucional;
      };
      if (!res.ok || !json.contexto) {
        setErrorRegistro(json.error ?? 'No se pudo registrar en D1 (verifica wrangler pages dev).');
        return;
      }
      setModalAbierto(false);
      onEstablecimientoCreado(json.contexto);
    } catch {
      setErrorRegistro('Error de red al conectar con POST /api/establecimientos.');
    } finally {
      setGuardando(false);
    }
  };

  const cambiarDependencia = (nuevaDep: Dependencia) => {
    const base = {
      id: perfil.id,
      rbd: perfil.rbd,
      dv_rbd: perfil.dv_rbd,
      nombre: perfil.nombre,
      rut_sostenedor: perfil.rut_sostenedor,
      nombre_sostenedor: perfil.nombre_sostenedor,
      comuna: perfil.comuna,
      region: perfil.region,
      imparte_parvularia: perfil.imparte_parvularia,
      imparte_basica: perfil.imparte_basica,
      imparte_media: perfil.imparte_media,
      tiene_jec: perfil.tiene_jec,
      matricula_actual: perfil.matricula_actual,
      ive_sinae_pct: nuevaDep === 'PARTICULAR_PAGADO' ? null : (perfil.ive_sinae_pct ?? 65),
      categoria_desempeno_agencia: perfil.categoria_desempeno_agencia,
    };

    if (nuevaDep === 'MUNICIPAL_SLEP') {
      setPerfil({
        ...base,
        dependencia: 'MUNICIPAL_SLEP',
        tiene_convenio_sep: true,
        tiene_pie: true,
        adscrito_sae: true,
        sujeto_compras_publicas: true,
        tiene_cobro_financiamiento_compartido: false,
      });
    } else if (nuevaDep === 'PARTICULAR_SUBVENCIONADO') {
      setPerfil({
        ...base,
        dependencia: 'PARTICULAR_SUBVENCIONADO',
        tiene_convenio_sep: true,
        tiene_pie: true,
        adscrito_sae: true,
        sujeto_compras_publicas: false,
        tiene_cobro_financiamiento_compartido: false,
      });
    } else if (nuevaDep === 'PARTICULAR_PAGADO') {
      setPerfil({
        ...base,
        dependencia: 'PARTICULAR_PAGADO',
        tiene_convenio_sep: false,
        tiene_pie: false,
        adscrito_sae: false,
        sujeto_compras_publicas: false,
        tiene_cobro_financiamiento_compartido: false,
      });
    } else {
      setPerfil({
        ...base,
        dependencia: 'ADM_DELEGADA',
        tiene_convenio_sep: true,
        tiene_pie: true,
        adscrito_sae: true,
        sujeto_compras_publicas: false,
        tiene_cobro_financiamiento_compartido: false,
      });
    }
  };

  const validacionZod = useMemo(() => PerfilEstablecimientoSchema.safeParse(perfil), [perfil]);

  const obligacionesAplicables = useMemo(
    () => filtrarMatrizNormativa(perfil, catalogo),
    [perfil, catalogo]
  );

  const obligacionesFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return obligacionesAplicables.filter((o) => {
      if (severidadFiltro !== 'TODAS' && o.severidad_sie !== severidadFiltro) return false;
      if (!q) return true;
      return (
        o.codigo.toLowerCase().includes(q) ||
        o.titulo.toLowerCase().includes(q) ||
        o.cuerpo_legal.toLowerCase().includes(q) ||
        o.criterio_fiscalizacion_sie.toLowerCase().includes(q)
      );
    });
  }, [obligacionesAplicables, busqueda, severidadFiltro]);

  const resumen = useMemo(() => {
    return {
      graves: obligacionesAplicables.filter((o) => o.severidad_sie === 'GRAVE').length,
      menosGraves: obligacionesAplicables.filter((o) => o.severidad_sie === 'MENOS_GRAVE').length,
      leves: obligacionesAplicables.filter((o) => o.severidad_sie === 'LEVE').length,
      utmMaxTotal: obligacionesAplicables.reduce((s, o) => s + o.utm_max, 0),
    };
  }, [obligacionesAplicables]);

  const esPagado = perfil.dependencia === 'PARTICULAR_PAGADO';

  return (
    <div className="space-y-6">
      {/* Panel de Configuración del Perfilador */}
      <div className="radar-card rounded-xl border p-5 transition-colors duration-200">
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-5 w-5 text-[var(--accent)]" />
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Perfilador Normativo Dinámico Institucional
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Modifica dependencia, niveles y programas para recalcular en vivo la matriz fiscalizable SIE
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium ${
                validacionZod.success
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
                  : 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300'
              }`}
            >
              {validacionZod.success ? 'Perfil Válido (Ley 20.529)' : 'Combinación Inválida'}
            </span>
            <button
              type="button"
              onClick={() => setModalAbierto(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-on)] transition hover:bg-[var(--accent-hover)]"
            >
              <Plus className="h-3.5 w-3.5" />
              Registrar establecimiento propio
            </button>
          </div>
        </div>

        {/* Selector de Dependencia */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {(['MUNICIPAL_SLEP', 'PARTICULAR_SUBVENCIONADO', 'PARTICULAR_PAGADO', 'ADM_DELEGADA'] as Dependencia[]).map(
            (dep) => {
              const active = perfil.dependencia === dep;
              return (
                <button
                  key={dep}
                  type="button"
                  onClick={() => cambiarDependencia(dep)}
                  className={`rounded-lg border px-3.5 py-2.5 text-left text-xs font-medium transition ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)] font-semibold'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {DEPENDENCIA_LABELS[dep]}
                </button>
              );
            }
          )}
        </div>

        {/* Toggles de Niveles y Regímenes */}
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="radar-surface-2 rounded-lg border p-4">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Niveles Educativos Impartidos
            </h3>
            <div className="flex flex-wrap gap-3">
              {(
                [
                  ['imparte_parvularia', 'Ed. Parvularia (Circ. 860 / D.373)'],
                  ['imparte_basica', 'Ed. Básica (Circ. 482 / D.67)'],
                  ['imparte_media', 'Ed. Media (Ley 20.418 / PAES)'],
                  ['tiene_jec', 'Jornada Escolar Completa (JEC)'],
                ] as const
              ).map(([campo, label]) => (
                <label
                  key={campo}
                  className="flex cursor-pointer items-center gap-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
                >
                  <input
                    type="checkbox"
                    checked={perfil[campo]}
                    onChange={(e) => setPerfil({ ...perfil, [campo]: e.target.checked })}
                    className="h-3.5 w-3.5 accent-[var(--accent)]"
                  />
                  {label}
                </label>
              ))}
            </div>
          </div>

          <div className="radar-surface-2 rounded-lg border p-4">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Subvenciones, Programas y Régimen Financiero
            </h3>
            <div className="flex flex-wrap gap-3">
              <label
                className={`flex items-center gap-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs ${
                  esPagado ? 'cursor-not-allowed opacity-55 text-[var(--text-secondary)]' : 'cursor-pointer text-[var(--text-primary)]'
                }`}
              >
                <input
                  type="checkbox"
                  disabled={esPagado}
                  checked={perfil.tiene_convenio_sep}
                  onChange={(e) => {
                    if (perfil.dependencia !== 'PARTICULAR_PAGADO') {
                      setPerfil({ ...perfil, tiene_convenio_sep: e.target.checked });
                    }
                  }}
                  className="h-3.5 w-3.5 accent-[var(--accent)]"
                />
                Convenio SEP (Ley 20.248)
                {esPagado && <Lock className="h-3 w-3 text-[var(--text-muted)]" />}
              </label>

              <label
                className={`flex items-center gap-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs ${
                  esPagado ? 'cursor-not-allowed opacity-55 text-[var(--text-secondary)]' : 'cursor-pointer text-[var(--text-primary)]'
                }`}
              >
                <input
                  type="checkbox"
                  disabled={esPagado}
                  checked={perfil.tiene_pie}
                  onChange={(e) => {
                    if (perfil.dependencia !== 'PARTICULAR_PAGADO') {
                      setPerfil({ ...perfil, tiene_pie: e.target.checked });
                    }
                  }}
                  className="h-3.5 w-3.5 accent-[var(--accent)]"
                />
                Programa PIE (D.170)
                {esPagado && <Lock className="h-3 w-3 text-[var(--text-muted)]" />}
              </label>

              <div className="flex items-center gap-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-secondary)]">
                <Lock className="h-3 w-3 text-[var(--accent)]" />
                Compras Públicas:{' '}
                <strong className="text-[var(--text-primary)]">
                  {perfil.sujeto_compras_publicas ? 'Obligatorio (SLEP/Muni)' : 'No aplica'}
                </strong>
              </div>

              <div className="flex items-center gap-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-secondary)]">
                <Lock className="h-3 w-3 text-[var(--accent)]" />
                Adscrito SAE:{' '}
                <strong className="text-[var(--text-primary)]">{perfil.adscrito_sae ? 'Sí' : 'No'}</strong>
              </div>
            </div>

            {esPagado && (
              <p className="mt-2.5 text-[11px] font-medium text-amber-800 dark:text-amber-300/90">
                Restricción legal automática: Un establecimiento Particular Pagado no puede suscribir SEP, PIE subvencionado ni SAE, pero sí está fiscalizado por Circular 482/860, Circular 586 (DEC), Ley 21.801, Ley 21.809, D.67, PISE, Ley Karin y Ley 21.719.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Resumen de Matriz Aplicable */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="radar-card rounded-xl border p-4">
          <span className="text-xs text-[var(--text-secondary)]">Obligaciones Aplicables</span>
          <div className="mt-1 text-2xl font-bold text-[var(--text-primary)]">
            {obligacionesAplicables.length}{' '}
            <span className="text-xs font-normal text-[var(--text-secondary)]">
              / {catalogo.length} catálogo
            </span>
          </div>
        </div>
        <div className="radar-card rounded-xl border border-red-200 p-4 dark:border-red-500/25">
          <span className="text-xs font-medium text-red-700 dark:text-red-300">
            Infracciones Graves
          </span>
          <div className="mt-1 text-2xl font-bold text-red-700 dark:text-red-300">
            {resumen.graves}
          </div>
        </div>
        <div className="radar-card rounded-xl border border-amber-200 p-4 dark:border-amber-500/25">
          <span className="text-xs font-medium text-amber-800 dark:text-amber-300">
            Menos Graves / Leves
          </span>
          <div className="mt-1 text-2xl font-bold text-amber-800 dark:text-amber-300">
            {resumen.menosGraves}{' '}
            <span className="text-sm font-normal text-sky-700 dark:text-sky-300">
              / {resumen.leves} leves
            </span>
          </div>
        </div>
        <div className="radar-card rounded-xl border p-4">
          <span className="text-xs text-[var(--text-secondary)]">Techo Teórico Acumulado</span>
          <div className="mt-1 font-mono text-xl font-bold text-[var(--accent-text)]">
            {resumen.utmMaxTotal.toLocaleString('es-CL')} UTM
          </div>
        </div>
      </div>

      {/* Tabla de Matriz Normativa */}
      <div className="radar-card rounded-xl border p-5 transition-colors duration-200">
        <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-2">
            <Scale className="h-5 w-5 text-[var(--accent)]" />
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Matriz Normativa Fiscalizable SIE ({obligacionesFiltradas.length})
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
              <input
                type="text"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar ley, circular o criterio..."
                className="w-60 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            {(['TODAS', 'GRAVE', 'MENOS_GRAVE', 'LEVE'] as const).map((sev) => (
              <button
                key={sev}
                type="button"
                onClick={() => setSeveridadFiltro(sev)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                  severidadFiltro === sev
                    ? 'bg-[var(--accent)] text-[var(--accent-on)]'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {sev === 'TODAS' ? 'Todas' : sev.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                <th className="py-3 pr-4">Código / Norma</th>
                <th className="py-3 pr-4">Severidad SIE y UTM</th>
                <th className="py-3 pr-4">Responsable</th>
                <th className="py-3">Criterio de Fiscalización SIE</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {obligacionesFiltradas.map((norma) => {
                const style = SEVERIDAD_SIE_STYLES[norma.severidad_sie];
                return (
                  <tr
                    key={norma.codigo}
                    onClick={() => onAbrirNorma?.(norma.codigo)}
                    className="cursor-pointer align-top transition hover:bg-[var(--bg-surface-2)]/70"
                    title="Haz clic para ver la ficha legal completa"
                  >
                    <td className="py-3.5 pr-4">
                      <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[var(--accent-text)]">
                        <BookOpen className="h-3 w-3 shrink-0" />
                        {norma.codigo}
                      </div>
                      <div className="mt-0.5 font-medium text-[var(--text-primary)]">
                        {norma.titulo}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                        {norma.cuerpo_legal}
                      </div>
                    </td>
                    <td className="whitespace-nowrap py-3.5 pr-4">
                      <span
                        className={`inline-block rounded border px-2 py-0.5 text-[11px] font-medium ${style.clase}`}
                      >
                        {style.label}
                      </span>
                      <div className="mt-1 font-mono text-[11px] text-[var(--text-secondary)]">
                        Hasta {formatClp(norma.utm_max * UTM_REFERENCIA_CL_2026)}
                      </div>
                    </td>
                    <td className="whitespace-nowrap py-3.5 pr-4">
                      <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2 py-1 text-[11px] font-medium text-[var(--text-primary)]">
                        {CARGO_LABELS[norma.cargo_responsable]}
                      </span>
                    </td>
                    <td className="py-3.5 leading-relaxed text-[var(--text-secondary)]">
                      {norma.criterio_fiscalizacion_sie}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Registrar Establecimiento Propio en D1 */}
      {modalAbierto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs">
          <div className="radar-card w-full max-w-lg rounded-xl border p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-[var(--accent)]" />
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Registrar Establecimiento Propio en D1
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalAbierto(false)}
                className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-2.5 text-xs text-[var(--text-secondary)]">
              Se guardará con el perfil normativo activo (
              <strong className="text-[var(--text-primary)]">
                {DEPENDENCIA_LABELS[perfil.dependencia]}
              </strong>
              , {obligacionesAplicables.length} obligaciones auto-generadas en{' '}
              <code>cumplimiento_normativo</code>) y activará el Modo Colegio Real.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <div>
                <label className="block text-[var(--text-secondary)]">RBD</label>
                <input
                  type="number"
                  value={formRbd}
                  onChange={(e) => setFormRbd(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-[var(--text-secondary)]">DV RBD (1 carácter)</label>
                <input
                  type="text"
                  maxLength={1}
                  value={formDv}
                  onChange={(e) => setFormDv(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 text-[var(--text-primary)]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[var(--text-secondary)]">Nombre Establecimiento</label>
                <input
                  type="text"
                  value={formNombre}
                  onChange={(e) => setFormNombre(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-[var(--text-secondary)]">RUT Sostenedor (Módulo 11)</label>
                <input
                  type="text"
                  value={formRutSost}
                  onChange={(e) => setFormRutSost(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-[var(--text-secondary)]">Matrícula Actual</label>
                <input
                  type="number"
                  value={formMatricula}
                  onChange={(e) => setFormMatricula(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 text-[var(--text-primary)]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[var(--text-secondary)]">Razón Social Sostenedor</label>
                <input
                  type="text"
                  value={formNombreSost}
                  onChange={(e) => setFormNombreSost(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-[var(--text-secondary)]">Comuna</label>
                <input
                  type="text"
                  value={formComuna}
                  onChange={(e) => setFormComuna(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-[var(--text-secondary)]">Región</label>
                <input
                  type="text"
                  value={formRegion}
                  onChange={(e) => setFormRegion(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 text-[var(--text-primary)]"
                />
              </div>
            </div>

            {errorRegistro && (
              <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700 dark:border-red-500/35 dark:bg-red-500/10 dark:text-red-300">
                {errorRegistro}
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalAbierto(false)}
                className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-2)] px-3.5 py-2 text-xs text-[var(--text-primary)]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={guardando}
                onClick={() => void registrarEstablecimientoEnD1()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-on)] hover:bg-[var(--accent-hover)] disabled:opacity-50"
              >
                {guardando && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Guardar en D1 y Activar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
