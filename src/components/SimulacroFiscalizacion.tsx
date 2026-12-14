import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Clock,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type {
  ContextoEvaluacionInstitucional,
  ObligacionNormativa,
  ResultadoEvaluacionInstitucional,
} from '../shared/contracts/radar-v2-contracts';
import { useAnimatedNumber } from '../hooks/useAnimatedNumber';
import {
  actualizarEstadoItemSimulacro,
  crearEstadoSimulacroInicial,
  evaluarSimulacroSie,
  type EstadoItemSimulacro,
  type MapaEstadosSimulacro,
} from '../utils/simulacro-sie';
import type { NotificarFn } from './ToastContainer';
import { RadarEmptyState } from './ui/EstadosVisuales';

interface SimulacroFiscalizacionProps {
  contexto: ContextoEvaluacionInstitucional;
  evaluacion: ResultadoEvaluacionInstitucional;
  catalogo: readonly ObligacionNormativa[];
  onAbrirNorma: (codigoNorma: string) => void;
  onNotificar?: NotificarFn;
}

type FiltroSimulacro = 'TODOS' | EstadoItemSimulacro;

export function SimulacroFiscalizacion({
  contexto,
  evaluacion,
  catalogo,
  onAbrirNorma,
  onNotificar,
}: SimulacroFiscalizacionProps) {
  const [estados, setEstados] = useState<MapaEstadosSimulacro>(() =>
    crearEstadoSimulacroInicial(contexto, evaluacion, catalogo)
  );
  const [filtro, setFiltro] = useState<FiltroSimulacro>('TODOS');

  // Reiniciar estados al cambiar de establecimiento o mes escolar
  useEffect(() => {
    setEstados(crearEstadoSimulacroInicial(contexto, evaluacion, catalogo));
    setFiltro('TODOS');
  }, [contexto.perfil.id, contexto.mes_escolar, contexto, evaluacion, catalogo]);

  const resumen = useMemo(
    () => evaluarSimulacroSie(contexto, evaluacion, catalogo, estados),
    [contexto, evaluacion, catalogo, estados]
  );

  const indiceAnimado = useAnimatedNumber(resumen.indicePreparacion, 320);
  const utmRiesgoAnimado = useAnimatedNumber(resumen.utmEnRiesgoActual, 320);

  const cambiarEstadoItem = (codigoNorma: string, nuevoEstado: EstadoItemSimulacro) => {
    const estadoPrevio = estados;
    if (estadoPrevio[codigoNorma] === nuevoEstado) return;

    const siguiente = actualizarEstadoItemSimulacro(estadoPrevio, codigoNorma, nuevoEstado);
    setEstados(siguiente);

    const etiqueta =
      nuevoEstado === 'VERIFICADO'
        ? 'marcado como Verificado'
        : nuevoEstado === 'BRECHA_CONFIRMADA'
          ? 'marcado como Brecha confirmada'
          : 'devuelto a Pendiente';

    onNotificar?.(`${codigoNorma} ${etiqueta} en Simulacro SIE`, 'success', {
      duracionMs: 5000,
      accion: {
        label: 'Deshacer',
        onClick: () => {
          setEstados(estadoPrevio);
        },
      },
    });
  };

  const restablecerSimulacro = () => {
    const estadoPrevio = estados;
    const inicial = crearEstadoSimulacroInicial(contexto, evaluacion, catalogo);
    setEstados(inicial);
    setFiltro('TODOS');

    onNotificar?.('Simulacro SIE restablecido al diagnóstico base', 'info', {
      duracionMs: 5000,
      accion: {
        label: 'Deshacer',
        onClick: () => {
          setEstados(estadoPrevio);
        },
      },
    });
  };

  const itemsFiltrados = useMemo(() => {
    if (filtro === 'TODOS') return resumen.items;
    return resumen.items.filter((i) => i.estado === filtro);
  }, [resumen.items, filtro]);

  const nivelPreparacionMeta =
    resumen.indicePreparacion >= 80
      ? { label: 'Listo para visita SIE', clase: 'radar-badge-ok', icon: ShieldCheck }
      : resumen.indicePreparacion >= 50
        ? { label: 'Preparación intermedia', clase: 'radar-badge-warn', icon: Clock }
        : { label: 'Riesgo alto ante visita', clase: 'radar-badge-critical', icon: ShieldAlert };

  const IconPrep = nivelPreparacionMeta.icon;

  const filtros: Array<{ id: FiltroSimulacro; label: string; count: number }> = [
    { id: 'TODOS', label: 'Todos', count: resumen.conteos.total },
    { id: 'PENDIENTE', label: 'Pendientes', count: resumen.conteos.pendientes },
    { id: 'VERIFICADO', label: 'Verificados', count: resumen.conteos.verificados },
    {
      id: 'BRECHA_CONFIRMADA',
      label: 'Brechas confirmadas',
      count: resumen.conteos.brechasConfirmadas,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Cabecera Ejecutiva del Simulacro SIE */}
      <section className="radar-card p-5 sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <ClipboardList className="h-5 w-5 text-[var(--accent-primary)]" aria-hidden="true" />
              <h1 className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
                Simulacro de Fiscalización SIE
              </h1>
              <span className={`radar-badge ${nivelPreparacionMeta.clase}`}>
                <IconPrep className="h-3.5 w-3.5" aria-hidden="true" />
                {nivelPreparacionMeta.label}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              Recorrido previo a una visita presencial de la Superintendencia de Educación para{' '}
              <strong className="text-[var(--text-primary)]">
                {contexto.perfil.nombre} (RBD {contexto.perfil.rbd}-{contexto.perfil.dv_rbd})
              </strong>
              . Verifica respaldos en memoria y genera la lista priorizada de cierre sin alterar D1.
            </p>

            {/* Barra visual de preparación */}
            <div className="max-w-xl pt-1">
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--text-secondary)]">
                  Índice de Preparación ante Visita SIE
                </span>
                <span
                  data-simulacro-indice="true"
                  className="font-mono text-sm font-bold tabular-nums text-[var(--text-primary)]"
                >
                  {indiceAnimado}%
                </span>
              </div>
              <div
                className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]"
                role="progressbar"
                aria-valuenow={resumen.indicePreparacion}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Índice de preparación ante visita SIE"
              >
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${resumen.indicePreparacion}%`,
                    backgroundColor:
                      resumen.indicePreparacion >= 80
                        ? 'var(--status-ok)'
                        : resumen.indicePreparacion >= 50
                          ? 'var(--status-warn)'
                          : 'var(--status-critical)',
                  }}
                />
              </div>
            </div>
          </div>

          {/* KPIs compactos + botón restablecer */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center lg:shrink-0">
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-[var(--status-ok-border)] bg-[var(--status-ok-bg)] px-3 py-2 text-center">
                <div
                  data-simulacro-verificados="true"
                  className="font-mono text-base font-bold tabular-nums text-[var(--status-ok)]"
                >
                  {resumen.conteos.verificados}/{resumen.conteos.total}
                </div>
                <div className="text-[10.5px] font-semibold text-[var(--status-ok)]">
                  Verificados
                </div>
              </div>
              <div className="rounded-xl border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] px-3 py-2 text-center">
                <div className="font-mono text-base font-bold tabular-nums text-[var(--status-warn)]">
                  {resumen.puntosCriticosSinRespaldo}
                </div>
                <div className="text-[10.5px] font-semibold text-[var(--status-warn)]">
                  Críticos pend.
                </div>
              </div>
              <div className="rounded-xl border border-[var(--status-critical-border)] bg-[var(--status-critical-bg)] px-3 py-2 text-center">
                <div className="font-mono text-base font-bold tabular-nums text-[var(--status-critical)]">
                  {utmRiesgoAnimado.toLocaleString('es-CL')}
                </div>
                <div className="text-[10.5px] font-semibold text-[var(--status-critical)]">
                  UTM en riesgo
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={restablecerSimulacro}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)] hover:text-[var(--accent-text)] print:hidden"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restablecer
            </button>
          </div>
        </div>

        {/* Filtros del recorrido (ocultos en impresión) */}
        <div
          className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-4 print:hidden"
          role="group"
          aria-label="Filtrar ítems del simulacro SIE"
        >
          {filtros.map((f) => {
            const activo = filtro === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={activo}
                onClick={() => setFiltro(f.id)}
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors duration-150 ${
                  activo
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-on)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span>{f.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                    activo
                      ? 'bg-white/20 text-current'
                      : 'bg-[var(--bg-surface)] text-[var(--text-primary)]'
                  }`}
                >
                  {f.count}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Grilla principal: Checklist Guiado + Panel de Cierre Priorizado */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.6fr_1fr]">
        {/* Columna izquierda: Recorrido guiado */}
        <section className="space-y-3" aria-label="Lista de verificación de fiscalización SIE">
          {itemsFiltrados.length === 0 ? (
            <RadarEmptyState
              titulo="Sin puntos en este filtro"
              descripcion="No hay obligaciones en el estado seleccionado dentro del simulacro."
              accion={{ label: 'Ver todos los puntos', onClick: () => setFiltro('TODOS') }}
            />
          ) : (
            itemsFiltrados.map((item) => {
              const verificado = item.estado === 'VERIFICADO';
              const brecha = item.estado === 'BRECHA_CONFIRMADA';

              return (
                <article
                  key={item.codigoNorma}
                  data-simulacro-item={item.codigoNorma}
                  data-simulacro-estado={item.estado}
                  className={`radar-card rounded-2xl border p-4 transition-colors duration-150 ${
                    brecha
                      ? 'border-[var(--status-critical-border)]'
                      : verificado
                        ? 'border-[var(--status-ok-border)]'
                        : 'border-[var(--border-subtle)]'
                  }`}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[var(--accent-text)]">
                          {item.codigoNorma}
                        </span>
                        <span className="radar-badge radar-badge-accent font-mono tabular-nums">
                          {item.nivel}
                        </span>
                        <span className="radar-badge radar-badge-critical font-mono tabular-nums">
                          Hasta {item.exposicionUtm.toLocaleString('es-CL')} UTM
                        </span>
                        {verificado ? (
                          <span className="radar-badge radar-badge-ok">
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            Verificado
                          </span>
                        ) : brecha ? (
                          <span className="radar-badge radar-badge-critical">
                            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                            Brecha confirmada
                          </span>
                        ) : (
                          <span className="radar-badge radar-badge-warn">
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            Pendiente
                          </span>
                        )}
                      </div>

                      <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                        {item.norma.titulo}
                      </h2>
                      <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                        <strong className="text-[var(--text-primary)]">Exigencia SIE:</strong>{' '}
                        {item.exigenciaFiscalizador}
                      </p>
                    </div>

                    {/* Acciones rápidas (ocultas al imprimir) */}
                    <div className="flex flex-wrap items-center gap-1.5 sm:flex-col sm:items-end print:hidden">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            cambiarEstadoItem(
                              item.codigoNorma,
                              verificado ? 'PENDIENTE' : 'VERIFICADO'
                            )
                          }
                          aria-pressed={verificado}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                            verificado
                              ? 'border-[var(--status-ok)] bg-[var(--status-ok-bg)] text-[var(--status-ok)]'
                              : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--status-ok)] hover:text-[var(--status-ok)]'
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Verificado
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            cambiarEstadoItem(
                              item.codigoNorma,
                              brecha ? 'PENDIENTE' : 'BRECHA_CONFIRMADA'
                            )
                          }
                          aria-pressed={brecha}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                            brecha
                              ? 'border-[var(--status-critical)] bg-[var(--status-critical-bg)] text-[var(--status-critical)]'
                              : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--status-critical)] hover:text-[var(--status-critical)]'
                          }`}
                        >
                          <ShieldAlert className="h-3.5 w-3.5" />
                          Brecha confirmada
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => onAbrirNorma(item.codigoNorma)}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-soft)]"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        Abrir ficha legal / evidencias
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </section>

        {/* Columna derecha: Panel de Cierre Priorizado */}
        <aside
          className="radar-card h-fit rounded-2xl border border-[var(--border-subtle)] p-5"
          aria-label="Panel de cierre priorizado antes de visita SIE"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
            <div>
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                Acciones de Cierre Priorizadas
              </h2>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Ordenadas por brechas confirmadas, severidad SIE y exposición UTM
              </p>
            </div>
            <span className="radar-badge radar-badge-critical font-mono tabular-nums">
              {resumen.accionesCierrePriorizadas.length}
            </span>
          </div>

          {resumen.accionesCierrePriorizadas.length === 0 ? (
            <div className="mt-4 rounded-xl border border-[var(--status-ok-border)] bg-[var(--status-ok-bg)] p-4 text-xs text-[var(--status-ok)]">
              <div className="flex items-center gap-2 font-bold">
                <ShieldCheck className="h-4 w-4" />
                Carpeta de fiscalización completa
              </div>
              <p className="mt-1">
                Todos los puntos del simulacro figuran verificados para este establecimiento.
              </p>
            </div>
          ) : (
            <ol className="mt-3 space-y-2.5">
              {resumen.accionesCierrePriorizadas.slice(0, 7).map((item, idx) => (
                <li
                  key={item.codigoNorma}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold text-[var(--accent-text)]">
                      #{idx + 1} · {item.codigoNorma}
                    </span>
                    <span className="font-mono text-[10.5px] font-semibold tabular-nums text-[var(--status-critical)]">
                      {item.exposicionUtm.toLocaleString('es-CL')} UTM
                    </span>
                  </div>
                  <p className="mt-1 leading-snug text-[var(--text-secondary)]">
                    {item.accionCierreSugerida}
                  </p>
                  <button
                    type="button"
                    onClick={() => onAbrirNorma(item.codigoNorma)}
                    className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent-text)] hover:underline print:hidden"
                  >
                    <BookOpen className="h-3 w-3" />
                    Revisar ficha y respaldos R2
                  </button>
                </li>
              ))}
            </ol>
          )}
        </aside>
      </div>
    </div>
  );
}
