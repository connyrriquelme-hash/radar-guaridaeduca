import type {
  CargoResponsable,
  ContextoEvaluacionInstitucional,
  ObligacionNormativa,
  ResultadoEvaluacionInstitucional,
} from '../shared/contracts/radar-v2-contracts';
import {
  evaluarSaludInstitucional,
  filtrarMatrizNormativa,
} from '../shared/engine/evaluador-institucional';

// =============================================================================
// MOTOR PURO E INMUTABLE DE PROYECCIÓN "WHAT-IF" (FASE D6.1)
// Opera 100% en memoria sin mutar el estado real ni persistir cambios en D1.
// =============================================================================

export interface EstadoSimulacionWhatIf {
  normasResueltas: Record<string, boolean>;
  nivelesAccionSimulados: Record<string, 0 | 1 | 2 | 3>;
}

export interface BrechaSimulableItem {
  codigo_norma: string;
  titulo: string;
  severidad: 'CRITICA' | 'ALTA' | 'MEDIA';
  utm_max: number;
  cargo_responsable: CargoResponsable;
  estado_actual: string;
}

export interface ResultadoSimulacionWhatIf {
  cumplimientoBase: number;
  cumplimientoSimulado: number;
  deltaCumplimiento: number;
  obligacionesCumplidasSimuladas: number;
  obligacionesAplicables: number;
  utmBase: number;
  utmSimuladas: number;
  utmEvitadas: number;
  clpEvitados: number;
  concrecionBase: number;
  concrecionSimulada: number;
  deltaConcrecion: number;
  distribucionNivelesSimulada: Record<0 | 1 | 2 | 3, number>;
  brechasResueltasCount: number;
  accionesElevadasCount: number;
  hayCambiosActivos: boolean;
  evaluacionProyectada: ResultadoEvaluacionInstitucional;
}

export type PresetSimulacionWhatIf = 'cerrar-criticas' | 'subir-n0-n1';

export interface RutaOptimaMeta {
  metaSolicitada: number;
  cumplimientoInicial: number;
  cumplimientoAlcanzado: number;
  metaAlcanzada: boolean;
  yaSuperabaMeta: boolean;
  brechasSeleccionadas: BrechaSimulableItem[];
  utmEvitadas: number;
  simulacion: EstadoSimulacionWhatIf;
}

export function crearSimulacionVacia(): EstadoSimulacionWhatIf {
  return {
    normasResueltas: {},
    nivelesAccionSimulados: {},
  };
}

/**
 * Extrae la lista consolidada de normas con brecha o alerta activa
 * ordenadas de mayor a menor exposición en UTM.
 */
export function extraerBrechasSimulables(
  contexto: ContextoEvaluacionInstitucional,
  evaluacionBase: ResultadoEvaluacionInstitucional,
  catalogo: ObligacionNormativa[]
): BrechaSimulableItem[] {
  const normasAplicables = filtrarMatrizNormativa(contexto.perfil, catalogo);
  const mapaNormas = new Map(normasAplicables.map((n) => [n.codigo, n]));
  const mapaCumpl = new Map(contexto.cumplimiento_normas.map((c) => [c.codigo_norma, c]));
  const itemsPorCodigo = new Map<string, BrechaSimulableItem>();

  // 1. Alertas activas del motor con código normativo asociado
  for (const alerta of evaluacionBase.alertas) {
    if (!alerta.norma_codigo) continue;
    const norma = mapaNormas.get(alerta.norma_codigo);
    const prev = itemsPorCodigo.get(alerta.norma_codigo);
    const utm = Math.max(alerta.utm_max, norma?.utm_max ?? 0);
    const sev: 'CRITICA' | 'ALTA' | 'MEDIA' =
      alerta.severidad === 'CRITICA'
        ? 'CRITICA'
        : alerta.severidad === 'ALTA'
          ? 'ALTA'
          : 'MEDIA';

    if (!prev || utm > prev.utm_max) {
      itemsPorCodigo.set(alerta.norma_codigo, {
        codigo_norma: alerta.norma_codigo,
        titulo: norma?.titulo ?? alerta.titulo,
        severidad: sev,
        utm_max: utm,
        cargo_responsable: norma?.cargo_responsable ?? alerta.cargo_responsable,
        estado_actual: mapaCumpl.get(alerta.norma_codigo)?.estado ?? 'PENDIENTE',
      });
    }
  }

  // 2. Obligaciones aplicables de la matriz que aún no figuran como CUMPLE
  for (const norma of normasAplicables) {
    const registro = mapaCumpl.get(norma.codigo);
    if (registro?.estado === 'CUMPLE' || registro?.estado === 'NO_APLICA') continue;
    if (itemsPorCodigo.has(norma.codigo)) continue;

    const sev: 'CRITICA' | 'ALTA' | 'MEDIA' =
      norma.severidad_sie === 'GRAVE'
        ? 'CRITICA'
        : norma.severidad_sie === 'MENOS_GRAVE'
          ? 'ALTA'
          : 'MEDIA';

    itemsPorCodigo.set(norma.codigo, {
      codigo_norma: norma.codigo,
      titulo: norma.titulo,
      severidad: sev,
      utm_max: norma.utm_max,
      cargo_responsable: norma.cargo_responsable,
      estado_actual: registro?.estado ?? 'PENDIENTE',
    });
  }

  return Array.from(itemsPorCodigo.values()).sort(
    (a, b) => b.utm_max - a.utm_max || a.codigo_norma.localeCompare(b.codigo_norma)
  );
}

/**
 * Aplica un preset rápido sobre una copia nueva del estado de simulación.
 */
export function aplicarPresetWhatIf(
  preset: PresetSimulacionWhatIf,
  contexto: ContextoEvaluacionInstitucional,
  evaluacionBase: ResultadoEvaluacionInstitucional,
  catalogo: ObligacionNormativa[],
  estadoActual: EstadoSimulacionWhatIf = crearSimulacionVacia()
): EstadoSimulacionWhatIf {
  const normasResueltas = { ...estadoActual.normasResueltas };
  const nivelesAccionSimulados = { ...estadoActual.nivelesAccionSimulados };

  if (preset === 'cerrar-criticas') {
    const brechas = extraerBrechasSimulables(contexto, evaluacionBase, catalogo);
    for (const b of brechas) {
      if (b.severidad === 'CRITICA') {
        normasResueltas[b.codigo_norma] = true;
      }
    }
  }

  if (preset === 'subir-n0-n1') {
    for (const acc of contexto.acciones_pme) {
      if (acc.evidencia_nivel_maximo <= 1) {
        nivelesAccionSimulados[acc.id] = 2;
      }
    }
  }

  return {
    normasResueltas,
    nivelesAccionSimulados,
  };
}

/**
 * Proyecta el estado normativo, financiero y PME de forma 100% inmutable.
 */
export function proyectarEscenarioWhatIf(
  contexto: ContextoEvaluacionInstitucional,
  evaluacionBase: ResultadoEvaluacionInstitucional,
  catalogo: ObligacionNormativa[],
  simulacion: EstadoSimulacionWhatIf
): ResultadoSimulacionWhatIf {
  const codigosActivos = new Set(
    Object.entries(simulacion.normasResueltas)
      .filter(([, activo]) => activo)
      .map(([codigo]) => codigo)
  );

  // 1. Clonar cumplimiento_normas y marcar normas simuladas como CUMPLE (100%)
  const cumplimientoClonado = contexto.cumplimiento_normas.map((item) =>
    codigosActivos.has(item.codigo_norma)
      ? { ...item, estado: 'CUMPLE' as const, porcentaje_avance: 100 }
      : { ...item }
  );
  const existentes = new Set(cumplimientoClonado.map((c) => c.codigo_norma));
  for (const codigo of codigosActivos) {
    if (!existentes.has(codigo)) {
      cumplimientoClonado.push({
        codigo_norma: codigo,
        estado: 'CUMPLE',
        porcentaje_avance: 100,
      });
    }
  }

  // 2. Clonar acciones_pme aplicando niveles simulados de evidencia (N0/N1 -> N2/N3)
  let accionesElevadasCount = 0;
  const accionesClonadas = contexto.acciones_pme.map((acc) => {
    const nivelSim = simulacion.nivelesAccionSimulados[acc.id];
    if (nivelSim !== undefined && nivelSim !== acc.evidencia_nivel_maximo) {
      accionesElevadasCount += 1;
      return { ...acc, evidencia_nivel_maximo: nivelSim };
    }
    return { ...acc };
  });

  // 3. Neutralizar en la copia los flags operacionales cuyas normas fueron resueltas
  const protocolosClonados = codigosActivos.has('LEY-21809-DEBIDO-PROC')
    ? contexto.protocolos_activos.map((p) => ({
        ...p,
        estado: 'CERRADO' as const,
        medida_proteccion_dia_1: true,
        monitoreo_pedagogico_suspension: true,
        notificado_sie_seremi_5_dias: true,
      }))
    : contexto.protocolos_activos.map((p) => ({ ...p }));

  const cursosPieClonados = codigosActivos.has('DEC-170-PIE-FUDEI')
    ? contexto.cursos_pie.map((c) => ({
        ...c,
        cantidad_neep: Math.min(2, c.cantidad_neep),
        cantidad_neet: Math.min(5, c.cantidad_neet),
        fudei_al_dia: c.fudei_al_dia + c.fudei_vencidos,
        fudei_vencidos: 0,
      }))
    : contexto.cursos_pie.map((c) => ({ ...c }));

  const ctxProyectado: ContextoEvaluacionInstitucional = {
    ...contexto,
    perfil: { ...contexto.perfil },
    coordinador_convivencia_exclusivo: codigosActivos.has('LEY-21809-COORD-EXCL')
      ? true
      : contexto.coordinador_convivencia_exclusivo,
    sesiones_consejo_escolar_realizadas: codigosActivos.has('GOB-CONSEJO-ESC')
      ? Math.max(4, contexto.sesiones_consejo_escolar_realizadas)
      : contexto.sesiones_consejo_escolar_realizadas,
    movimientos_sie_sin_accion_pme_count: codigosActivos.has('FIN-REND-SIE-SEP')
      ? 0
      : contexto.movimientos_sie_sin_accion_pme_count,
    movimientos_sie_sin_accion_pme_clp: codigosActivos.has('FIN-REND-SIE-SEP')
      ? 0
      : contexto.movimientos_sie_sin_accion_pme_clp,
    cumplimiento_normas: cumplimientoClonado,
    acciones_pme: accionesClonadas,
    protocolos_activos: protocolosClonados,
    cursos_pie: cursosPieClonados,
  };

  const evaluacionProyectada = evaluarSaludInstitucional(ctxProyectado, catalogo);

  const distribucionNivelesSimulada: Record<0 | 1 | 2 | 3, number> = { 0: 0, 1: 0, 2: 0, 3: 0 };
  for (const acc of accionesClonadas) {
    distribucionNivelesSimulada[acc.evidencia_nivel_maximo] += 1;
  }

  const brechasResueltasCount = codigosActivos.size;
  const hayCambiosActivos = brechasResueltasCount > 0 || accionesElevadasCount > 0;
  const utmBase = evaluacionBase.exposicion_sie_utm_max;
  const utmSimuladas = evaluacionProyectada.exposicion_sie_utm_max;
  const utmEvitadas = Math.max(0, utmBase - utmSimuladas);

  return {
    cumplimientoBase: evaluacionBase.cumplimiento_normativo_pct,
    cumplimientoSimulado: evaluacionProyectada.cumplimiento_normativo_pct,
    deltaCumplimiento:
      evaluacionProyectada.cumplimiento_normativo_pct - evaluacionBase.cumplimiento_normativo_pct,
    obligacionesCumplidasSimuladas: evaluacionProyectada.obligaciones_cumplidas_count,
    obligacionesAplicables: evaluacionProyectada.obligaciones_aplicables_count,
    utmBase,
    utmSimuladas,
    utmEvitadas,
    clpEvitados: utmEvitadas * contexto.utm_referencia_clp,
    concrecionBase: evaluacionBase.indice_concrecion_real_pct,
    concrecionSimulada: evaluacionProyectada.indice_concrecion_real_pct,
    deltaConcrecion:
      evaluacionProyectada.indice_concrecion_real_pct - evaluacionBase.indice_concrecion_real_pct,
    distribucionNivelesSimulada,
    brechasResueltasCount,
    accionesElevadasCount,
    hayCambiosActivos,
    evaluacionProyectada,
  };
}

/**
 * Calcula el conjunto mínimo de brechas (priorizando mayor impacto en UTM y cumplimiento)
 * necesario para alcanzar una meta objetivo de Cumplimiento SIE (%).
 * 100% puro e inmutable.
 */
export function calcularRutaOptimaMeta(
  contexto: ContextoEvaluacionInstitucional,
  evaluacionBase: ResultadoEvaluacionInstitucional,
  catalogo: ObligacionNormativa[],
  metaSiePorcentaje: number,
  estadoBase: EstadoSimulacionWhatIf = crearSimulacionVacia()
): RutaOptimaMeta {
  const meta = Math.max(0, Math.min(100, Math.round(metaSiePorcentaje)));
  const cumplimientoInicial = evaluacionBase.cumplimiento_normativo_pct;
  const nivelesBase = { ...estadoBase.nivelesAccionSimulados };

  if (cumplimientoInicial >= meta) {
    return {
      metaSolicitada: meta,
      cumplimientoInicial,
      cumplimientoAlcanzado: cumplimientoInicial,
      metaAlcanzada: true,
      yaSuperabaMeta: true,
      brechasSeleccionadas: [],
      utmEvitadas: 0,
      simulacion: {
        normasResueltas: {},
        nivelesAccionSimulados: nivelesBase,
      },
    };
  }

  const brechas = extraerBrechasSimulables(contexto, evaluacionBase, catalogo);
  if (brechas.length === 0) {
    return {
      metaSolicitada: meta,
      cumplimientoInicial,
      cumplimientoAlcanzado: cumplimientoInicial,
      metaAlcanzada: cumplimientoInicial >= meta,
      yaSuperabaMeta: false,
      brechasSeleccionadas: [],
      utmEvitadas: 0,
      simulacion: {
        normasResueltas: {},
        nivelesAccionSimulados: nivelesBase,
      },
    };
  }

  const normasResueltas: Record<string, boolean> = {};
  const seleccionadas: BrechaSimulableItem[] = [];
  let ultimaProyeccion = proyectarEscenarioWhatIf(contexto, evaluacionBase, catalogo, {
    normasResueltas,
    nivelesAccionSimulados: nivelesBase,
  });

  for (const brecha of brechas) {
    normasResueltas[brecha.codigo_norma] = true;
    seleccionadas.push({ ...brecha });
    ultimaProyeccion = proyectarEscenarioWhatIf(contexto, evaluacionBase, catalogo, {
      normasResueltas,
      nivelesAccionSimulados: nivelesBase,
    });
    if (ultimaProyeccion.cumplimientoSimulado >= meta) {
      break;
    }
  }

  return {
    metaSolicitada: meta,
    cumplimientoInicial,
    cumplimientoAlcanzado: ultimaProyeccion.cumplimientoSimulado,
    metaAlcanzada: ultimaProyeccion.cumplimientoSimulado >= meta,
    yaSuperabaMeta: false,
    brechasSeleccionadas: seleccionadas,
    utmEvitadas: ultimaProyeccion.utmEvitadas,
    simulacion: {
      normasResueltas: { ...normasResueltas },
      nivelesAccionSimulados: nivelesBase,
    },
  };
}
