import {
  CheckCircle2,
  FlaskConical,
  Layers,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import type { AccionPmeSnapshot } from '../shared/contracts/radar-v2-contracts';
import type {
  BrechaSimulableItem,
  EstadoSimulacionWhatIf,
  PresetSimulacionWhatIf,
  ResultadoSimulacionWhatIf,
  RutaOptimaMeta,
} from '../utils/simulador-what-if';
import { formatClp } from './formatters';
import { IlustracionEscuelaEquilibrio } from './ui/IlustracionesEducativas';

interface SimuladorWhatIfProps {
  abierto: boolean;
  brechas: BrechaSimulableItem[];
  accionesPme: AccionPmeSnapshot[];
  simulacion: EstadoSimulacionWhatIf;
  proyeccion: ResultadoSimulacionWhatIf;
  metaObjetivo: number;
  rutaMeta: RutaOptimaMeta | null;
  onCambiarMetaSie: (meta: number) => void;
  onToggleNorma: (codigoNorma: string) => void;
  onCambiarNivelAccion: (accionId: string, nivel: 0 | 1 | 2 | 3) => void;
  onAplicarPreset: (preset: PresetSimulacionWhatIf) => void;
  onRestablecer: () => void;
  onCerrar: () => void;
}

const MARCAS_META_SIE = [80, 90, 95, 100] as const;

export function SimuladorWhatIf({
  abierto,
  brechas,
  accionesPme,
  simulacion,
  proyeccion,
  metaObjetivo,
  rutaMeta,
  onCambiarMetaSie,
  onToggleNorma,
  onCambiarNivelAccion,
  onAplicarPreset,
  onRestablecer,
  onCerrar,
}: SimuladorWhatIfProps) {
  if (!abierto) return null;

  const accionesBajas = accionesPme.filter((a) => a.evidencia_nivel_maximo <= 1);

  return (
    <section
      aria-label="Simulador interactivo What-If"
      className="radar-card radar-stagger rounded-2xl border p-5 sm:p-6 transition-colors duration-200 print:hidden"
      style={{ borderColor: 'var(--accent-teal-border)' }}
    >
      {/* Cabecera */}
      <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
            style={{
              backgroundColor: 'var(--accent-teal-soft)',
              borderColor: 'var(--accent-teal-border)',
              color: 'var(--accent-teal)',
            }}
          >
            <FlaskConical className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="radar-h2">Simulador Interactivo &ldquo;What-If&rdquo;</h2>
              <span className="radar-badge radar-badge-teal px-2 py-0.5 text-[10px]">
                Solo en memoria · Sin guardar en D1
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Activa interruptores o escenarios rápidos para proyectar el impacto real en cumplimiento SIE, exposición UTM y concreción PME.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onCerrar}
          aria-label="Cerrar panel de simulación"
          className="inline-flex items-center gap-1 self-start rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] sm:self-center"
        >
          <X className="h-3.5 w-3.5" />
          Ocultar
        </button>
      </div>

      {/* Presets rápidos y resumen de deltas */}
      <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onAplicarPreset('cerrar-criticas')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-on)] transition duration-150 hover:bg-[var(--accent-primary-hover)] active:scale-[0.99]"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Cerrar brechas críticas
          </button>
          <button
            type="button"
            onClick={() => onAplicarPreset('subir-n0-n1')}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition duration-150 active:scale-[0.99]"
            style={{
              backgroundColor: 'var(--accent-teal-soft)',
              borderColor: 'var(--accent-teal-border)',
              color: 'var(--accent-teal)',
            }}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Elevar N0/N1 a N2
          </button>
          <button
            type="button"
            onClick={onRestablecer}
            disabled={!proyeccion.hayCambiosActivos}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restablecer datos reales
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
          <span
            className={`radar-badge px-2.5 py-1 ${
              proyeccion.deltaCumplimiento > 0 ? 'radar-badge-ok' : 'radar-badge-accent'
            }`}
          >
            {proyeccion.deltaCumplimiento >= 0
              ? `+${proyeccion.deltaCumplimiento}%`
              : `${proyeccion.deltaCumplimiento}%`}{' '}
            SIE
          </span>
          <span
            className={`radar-badge px-2.5 py-1 ${
              proyeccion.utmEvitadas > 0 ? 'radar-badge-ok' : 'radar-badge-accent'
            }`}
          >
            -{proyeccion.utmEvitadas.toLocaleString('es-CL')} UTM evitadas
          </span>
          {proyeccion.deltaConcrecion > 0 && (
            <span className="radar-badge radar-badge-teal px-2.5 py-1">
              +{proyeccion.deltaConcrecion}% Concreción
            </span>
          )}
        </div>
      </div>

      {/* Planificador de Meta SIE con Slider (Fase D7) */}
      <div className="mt-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 shrink-0 text-[var(--accent-teal)]" aria-hidden="true" />
            <div>
              <label
                htmlFor="slider-meta-sie"
                className="text-xs font-bold text-[var(--text-primary)]"
              >
                Planificador de Meta SIE
              </label>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Desliza el objetivo para activar automáticamente la ruta óptima de cierre de brechas
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">Objetivo:</span>
            <span
              data-meta-sie-valor="true"
              className="radar-badge radar-badge-teal px-2.5 py-1 font-mono text-xs font-bold tabular-nums"
            >
              {metaObjetivo}% SIE
            </span>
          </div>
        </div>

        <div className="mt-3 flex flex-col gap-2">
          <input
            id="slider-meta-sie"
            type="range"
            min={Math.min(70, proyeccion.cumplimientoBase)}
            max={100}
            step={1}
            value={metaObjetivo}
            onChange={(e) => onCambiarMetaSie(Number(e.target.value))}
            aria-label="Meta objetivo de Cumplimiento SIE en porcentaje"
            aria-valuetext={`${metaObjetivo}% de cumplimiento SIE`}
            className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-[var(--bg-surface)] accent-[var(--accent-teal)]"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-mono tabular-nums text-[var(--text-secondary)]">
              Base actual: <strong>{proyeccion.cumplimientoBase}%</strong>
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {MARCAS_META_SIE.map((marca) => (
                <button
                  key={marca}
                  type="button"
                  onClick={() => onCambiarMetaSie(marca)}
                  className={`rounded-md border px-2 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums transition ${
                    metaObjetivo === marca
                      ? 'border-[var(--accent-teal)] bg-[var(--accent-teal)] text-white dark:text-slate-950'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--accent-teal)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {marca}%
                </button>
              ))}
            </div>
          </div>
        </div>

        {rutaMeta && (
          <div
            data-meta-sie-resumen="true"
            className="mt-2.5 rounded-lg border border-[var(--accent-teal-border)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
          >
            {rutaMeta.yaSuperabaMeta ? (
              <span>
                El establecimiento ya cumple o supera la meta de{' '}
                <strong className="font-mono tabular-nums">{rutaMeta.metaSolicitada}% SIE</strong>{' '}
                (actual: <strong className="font-mono tabular-nums">{rutaMeta.cumplimientoInicial}%</strong>).
              </span>
            ) : rutaMeta.brechasSeleccionadas.length > 0 ? (
              <span>
                Cierra{' '}
                <strong className="font-mono tabular-nums text-[var(--accent-teal)]">
                  {rutaMeta.brechasSeleccionadas.length} brecha(s) clave
                </strong>{' '}
                para alcanzar{' '}
                <strong className="font-mono tabular-nums">
                  {rutaMeta.cumplimientoAlcanzado}% SIE
                </strong>{' '}
                y evitar{' '}
                <strong className="font-mono tabular-nums text-[var(--status-ok)]">
                  {rutaMeta.utmEvitadas.toLocaleString('es-CL')} UTM
                </strong>
                .
              </span>
            ) : (
              <span>No hay brechas adicionales disponibles para elevar el cumplimiento.</span>
            )}
          </div>
        )}
      </div>

      {/* Lista interactiva de brechas normativas */}
      <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="radar-meta-label">
              Normas con brecha o alerta ({brechas.length})
            </span>
            {proyeccion.clpEvitados > 0 && (
              <span className="font-mono text-[11px] font-semibold" style={{ color: 'var(--status-ok)' }}>
                Ahorro potencial: {formatClp(proyeccion.clpEvitados)}
              </span>
            )}
          </div>

          {brechas.length === 0 ? (
            <div className="radar-surface-2 flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--status-ok-border)] p-6 text-center">
              <IlustracionEscuelaEquilibrio className="h-14 w-14" />
              <p className="mt-2 text-xs font-semibold text-[var(--text-primary)]">
                Este establecimiento no presenta brechas normativas pendientes.
              </p>
            </div>
          ) : (
            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {brechas.map((b) => {
                const resuelta = Boolean(simulacion.normasResueltas[b.codigo_norma]);
                return (
                  <div
                    key={b.codigo_norma}
                    className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs transition-colors duration-150 ${
                      resuelta
                        ? 'border-[var(--status-ok-border)] bg-[var(--status-ok-bg)]'
                        : 'radar-surface-2 border-[var(--border-subtle)]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[11px] font-bold text-[var(--accent-text)]">
                          {b.codigo_norma}
                        </span>
                        <span
                          className={`radar-badge px-2 py-0.2 text-[10px] ${
                            resuelta
                              ? 'radar-badge-ok'
                              : b.severidad === 'CRITICA'
                                ? 'radar-badge-critical'
                                : b.severidad === 'ALTA'
                                  ? 'radar-badge-warn'
                                  : 'radar-badge-accent'
                          }`}
                        >
                          {resuelta ? 'Simulada resuelta' : b.severidad}
                        </span>
                        {b.utm_max > 0 && (
                          <span className="font-mono text-[11px] font-semibold tabular-nums text-[var(--text-secondary)]">
                            {b.utm_max.toLocaleString('es-CL')} UTM
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate font-medium text-[var(--text-primary)]" title={b.titulo}>
                        {b.titulo}
                      </p>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={resuelta}
                      aria-label={`Simular resolución de ${b.codigo_norma}`}
                      onClick={() => onToggleNorma(b.codigo_norma)}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-150 ${
                        resuelta
                          ? 'border-[var(--status-ok)] bg-[var(--status-ok)]'
                          : 'border-[var(--border-strong)] bg-[var(--bg-canvas)]'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform duration-150 ${
                          resuelta ? 'translate-x-5' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Simulación de mejora de evidencias PME N0/N1 -> N2/N3 */}
        <div className="xl:col-span-5">
          <div className="mb-2.5 flex items-center gap-1.5">
            <Layers className="h-3.5 w-3.5 text-[var(--accent-teal)]" />
            <span className="radar-meta-label">
              Elevar evidencias PME (N0/N1 → N2/N3)
            </span>
          </div>

          {accionesBajas.length === 0 ? (
            <div className="radar-surface-2 flex items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] p-4 text-xs text-[var(--text-secondary)]">
              <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: 'var(--status-ok)' }} />
              <span>Todas las acciones PME ya cuentan con evidencia Nivel 2 o Nivel 3.</span>
            </div>
          ) : (
            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {accionesBajas.map((acc) => {
                const nivelActual =
                  simulacion.nivelesAccionSimulados[acc.id] ?? acc.evidencia_nivel_maximo;
                const elevado = nivelActual !== acc.evidencia_nivel_maximo;
                return (
                  <div
                    key={acc.id}
                    className={`rounded-xl border p-3 text-xs transition-colors ${
                      elevado
                        ? 'border-[var(--accent-teal-border)] bg-[var(--accent-teal-soft)]'
                        : 'radar-surface-2 border-[var(--border-subtle)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold text-[var(--accent-text)]">
                        {acc.codigo_accion}
                      </span>
                      <span className="font-mono text-[10px] text-[var(--text-secondary)]">
                        Base: N{acc.evidencia_nivel_maximo}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate font-medium text-[var(--text-primary)]" title={acc.nombre}>
                      {acc.nombre}
                    </p>
                    <div className="mt-2 flex items-center gap-1.5">
                      {([acc.evidencia_nivel_maximo, 2, 3] as Array<0 | 1 | 2 | 3>)
                        .filter((v, idx, arr) => arr.indexOf(v) === idx)
                        .map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => onCambiarNivelAccion(acc.id, n)}
                            className={`rounded-lg border px-2 py-0.5 font-mono text-[11px] font-semibold transition ${
                              nivelActual === n
                                ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-on)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            N{n}
                          </button>
                        ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
