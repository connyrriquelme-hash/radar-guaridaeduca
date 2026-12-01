import type { D1Database } from '@cloudflare/workers-types';
import type {
  AccionPmeSnapshot,
  ContextoEvaluacionInstitucional,
  DimensionPme,
  ResumenCierreAnual,
} from '../../src/shared/contracts/radar-v2-contracts';
import {
  calcularConcrecionRealAccion,
  ETIQUETAS_DIMENSION_PME,
} from '../../src/shared/engine/evaluador-institucional';
import { DEMO_ESTABLECIMIENTOS } from '../../src/shared/data/demo-establecimientos';

const DIMENSIONES: DimensionPme[] = [
  'GESTION_PEDAGOGICA',
  'LIDERAZGO',
  'CONVIVENCIA_ESCOLAR',
  'GESTION_RECURSOS',
];

function construirMatrizDimensiones(acciones: AccionPmeSnapshot[]) {
  return DIMENSIONES.map((dim) => {
    const lista = acciones.filter((a) => a.dimension === dim);
    let noImpl = 0;
    let inicial = 0;
    let parcial = 0;
    let adecuada = 0;
    let optima = 0;
    let evN1 = 0;
    let evN2N3 = 0;

    for (const a of lista) {
      if (a.avance_pedagogico_pct <= 0) noImpl += 1;
      else if (a.avance_pedagogico_pct <= 25) inicial += 1;
      else if (a.avance_pedagogico_pct <= 50) parcial += 1;
      else if (a.avance_pedagogico_pct <= 75) adecuada += 1;
      else optima += 1;

      if (a.evidencia_nivel_maximo <= 1) evN1 += 1;
      else evN2N3 += 1;
    }

    const concrecionReal =
      lista.length > 0
        ? Math.round(
            lista.reduce((s, a) => s + calcularConcrecionRealAccion(a), 0) / lista.length
          )
        : 0;

    return {
      dimension: dim,
      etiqueta: ETIQUETAS_DIMENSION_PME[dim],
      total_acciones: lista.length,
      no_implementada: noImpl,
      inicial,
      parcial,
      adecuada,
      optima,
      evidencias_n1_o_cero: evN1,
      evidencias_n2_n3: evN2N3,
      concrecion_real_pct: concrecionReal,
    };
  });
}

export function construirResumenCierreDemo(
  ctx: ContextoEvaluacionInstitucional
): ResumenCierreAnual {
  const esPagado = ctx.perfil.dependencia === 'PARTICULAR_PAGADO';

  // Agrupar por fuente desde acciones_pme
  const mapaFuentes = new Map<
    string,
    { asignado: number; ejecutado: number; rrhh: number }
  >();

  for (const a of ctx.acciones_pme) {
    const fuente = esPagado ? 'PRIVADO' : a.fuente_financiamiento;
    const prev = mapaFuentes.get(fuente) ?? { asignado: 0, ejecutado: 0, rrhh: 0 };
    const esRrhh =
      a.nombre.toLowerCase().includes('dupla') ||
      a.nombre.toLowerCase().includes('co-docencia') ||
      a.nombre.toLowerCase().includes('mentoría') ||
      a.cargo_responsable === 'CONVIVENCIA';
    mapaFuentes.set(fuente, {
      asignado: prev.asignado + a.presupuesto_planificado_clp,
      ejecutado: prev.ejecutado + a.presupuesto_ejecutado_clp,
      rrhh: prev.rrhh + (esRrhh ? Math.round(a.presupuesto_ejecutado_clp * 0.72) : 0),
    });
  }

  const balanceFuentes = Array.from(mapaFuentes.entries()).map(([fuente, v]) => ({
    fuente,
    asignado_clp: v.asignado,
    ejecutado_clp: v.ejecutado,
    saldo_clp: Math.max(0, v.asignado - v.ejecutado),
    ejecucion_pct: v.asignado > 0 ? Math.round((v.ejecutado / v.asignado) * 100) : 0,
    rrhh_clp: v.rrhh,
    rrhh_pct: v.ejecutado > 0 ? Math.round((v.rrhh / v.ejecutado) * 100) : 0,
  }));

  const gastosSinAccion =
    ctx.movimientos_sie_sin_accion_pme_count > 0
      ? [
          {
            id: 'descalce-demo-1',
            fecha_egreso: '2026-06-18',
            fuente: 'SEP',
            monto_clp: Math.round(ctx.movimientos_sie_sin_accion_pme_clp * 0.65),
            numero_documento: 'FAC-8821',
            glosa: 'Capacitación ATE sin código de acción PME imputado',
          },
          {
            id: 'descalce-demo-2',
            fecha_egreso: '2026-08-04',
            fuente: 'SEP',
            monto_clp: Math.round(ctx.movimientos_sie_sin_accion_pme_clp * 0.35),
            numero_documento: 'FAC-9014',
            glosa: 'Compra licencias digitales pendiente de vinculación PME',
          },
        ]
      : [];

  const atePendientes =
    ctx.perfil.dependencia === 'MUNICIPAL_SLEP'
      ? [
          {
            rut_proveedor: '77.412.890-3',
            razon_social: 'Consultora Educativa Innovación Sur SpA (ATE)',
            registro_ate_vigente: true,
            declaracion_l20845: false,
          },
        ]
      : [];

  return {
    establecimiento_id: ctx.perfil.id,
    rbd: ctx.perfil.rbd,
    anio_escolar: ctx.anio_escolar,
    origen: 'demo_sintetico',
    balance_fuentes: balanceFuentes,
    gastos_sin_accion_pme: gastosSinAccion,
    proveedores_ate_pendientes_l20845: atePendientes,
    matriz_concrecion_dimensiones: construirMatrizDimensiones(ctx.acciones_pme),
    trayectoria_dia: [
      {
        asignatura: 'Lectura',
        nivel: '4° Básico',
        dia_inicio_pct: esPagado ? 72.0 : 54.2,
        dia_intermedio_pct: esPagado ? 79.5 : 63.8,
        dia_cierre_pct: esPagado ? 85.4 : 71.5,
        variacion_pts: esPagado ? 13.4 : 17.3,
      },
      {
        asignatura: 'Matemática',
        nivel: '4° Básico',
        dia_inicio_pct: esPagado ? 68.5 : 48.5,
        dia_intermedio_pct: esPagado ? 74.2 : 56.0,
        dia_cierre_pct: esPagado ? 81.0 : 64.4,
        variacion_pts: esPagado ? 12.5 : 15.9,
      },
      {
        asignatura: 'Lectura',
        nivel: '2° Medio',
        dia_inicio_pct: esPagado ? 74.0 : 58.0,
        dia_intermedio_pct: esPagado ? 78.8 : 62.5,
        dia_cierre_pct: esPagado ? 83.2 : 68.1,
        variacion_pts: esPagado ? 9.2 : 10.1,
      },
    ],
    eficiencia_interna: [
      {
        periodo: 'MARZO',
        nivel_educativo: 'GENERAL',
        matricula_inicial: ctx.perfil.matricula_actual,
        matricula_final: ctx.perfil.matricula_actual,
        retiros: 0,
        asistencia_promedio_pct: esPagado ? 94.8 : 91.2,
        inasistencia_grave_pct: esPagado ? 3.2 : 8.4,
        aprobacion_pct: 98.5,
        repitencia_pct: 1.5,
      },
      {
        periodo: 'SEMESTRE_1',
        nivel_educativo: 'GENERAL',
        matricula_inicial: ctx.perfil.matricula_actual,
        matricula_final: ctx.perfil.matricula_actual - (esPagado ? 4 : 14),
        retiros: esPagado ? 4 : 14,
        asistencia_promedio_pct: esPagado ? 93.5 : 88.5,
        inasistencia_grave_pct: esPagado ? 4.1 : 12.1,
        aprobacion_pct: esPagado ? 98.1 : 95.4,
        repitencia_pct: esPagado ? 1.9 : 4.6,
      },
      {
        periodo: 'CIERRE_ANUAL',
        nivel_educativo: 'GENERAL',
        matricula_inicial: ctx.perfil.matricula_actual,
        matricula_final: ctx.perfil.matricula_actual - (esPagado ? 6 : 21),
        retiros: esPagado ? 6 : 21,
        asistencia_promedio_pct: esPagado ? 94.1 : 89.8,
        inasistencia_grave_pct: esPagado ? 3.8 : 10.5,
        aprobacion_pct: esPagado ? 98.8 : 96.8,
        repitencia_pct: esPagado ? 1.2 : 3.2,
      },
    ],
  };
}

export async function obtenerResumenCierreDesdeD1(
  db: D1Database | undefined,
  establecimientoId: string
): Promise<ResumenCierreAnual | null> {
  // Si coincide con uno de los 3 demos y no está en D1, devolver resumen demo
  const demoMatch = Object.values(DEMO_ESTABLECIMIENTOS).find(
    (d) => d.perfil.id === establecimientoId
  );

  if (!db) {
    return demoMatch ? construirResumenCierreDemo(demoMatch) : null;
  }

  const estab = await db
    .prepare('SELECT id, rbd, sostenedor_id, dependencia FROM establecimientos WHERE id = ? LIMIT 1')
    .bind(establecimientoId)
    .first<{ id: string; rbd: number; sostenedor_id: string; dependencia: string }>();

  if (!estab) {
    return demoMatch ? construirResumenCierreDemo(demoMatch) : null;
  }

  const anio = await db
    .prepare('SELECT id, anio FROM anios_escolares WHERE establecimiento_id = ? ORDER BY anio DESC LIMIT 1')
    .bind(establecimientoId)
    .first<{ id: string; anio: number }>();

  if (!anio) return null;

  const [accRes, movRes, ateRes, resApr, efRes] = await Promise.all([
    db
      .prepare(
        `SELECT a.*, COALESCE((SELECT MAX(e.nivel_calidad) FROM evidencias e WHERE e.accion_id = a.id), 0) AS ev_nivel
         FROM pme_acciones a WHERE a.anio_escolar_id = ?`
      )
      .bind(anio.id)
      .all<Record<string, unknown>>(),
    db
      .prepare('SELECT * FROM presupuesto_movimientos WHERE anio_escolar_id = ? ORDER BY fecha_egreso DESC')
      .bind(anio.id)
      .all<Record<string, unknown>>(),
    db
      .prepare(
        'SELECT rut_proveedor, razon_social, registro_ate_mineduc_vigente, declaracion_no_persona_relacionada_l20845 FROM proveedores_y_ates WHERE sostenedor_id = ? AND es_ate = 1 AND declaracion_no_persona_relacionada_l20845 = 0'
      )
      .bind(estab.sostenedor_id)
      .all<Record<string, unknown>>(),
    db
      .prepare('SELECT * FROM resultados_aprendizaje WHERE anio_escolar_id = ?')
      .bind(anio.id)
      .all<Record<string, unknown>>(),
    db
      .prepare('SELECT * FROM indicadores_eficiencia WHERE anio_escolar_id = ? ORDER BY mes ASC')
      .bind(anio.id)
      .all<Record<string, unknown>>(),
  ]);

  const acciones: AccionPmeSnapshot[] = (accRes.results ?? []).map((r) => {
    const n = Number(r.ev_nivel ?? 0);
    return {
      id: String(r.id),
      codigo_accion: String(r.codigo_accion),
      nombre: String(r.nombre),
      dimension: r.dimension as DimensionPme,
      subdimension: String(r.subdimension),
      codigo_eid: 'EID',
      fuente_financiamiento: r.fuente_financiamiento as AccionPmeSnapshot['fuente_financiamiento'],
      cargo_responsable: r.cargo_responsable as AccionPmeSnapshot['cargo_responsable'],
      presupuesto_planificado_clp: Number(r.presupuesto_planificado_clp),
      presupuesto_ejecutado_clp: Number(r.presupuesto_ejecutado_clp),
      avance_pedagogico_pct: Number(r.avance_pedagogico_pct),
      evidencia_nivel_maximo: (n >= 0 && n <= 3 ? n : 0) as 0 | 1 | 2 | 3,
      evidencias_resumen: '',
    };
  });

  // Balance por fuente combinando asignado (pme_acciones) y ejecutado/RRHH (movimientos o acciones)
  const mapaFuentes = new Map<string, { asignado: number; ejecutado: number; rrhh: number }>();
  for (const r of accRes.results ?? []) {
    const fuente = String(r.fuente_financiamiento);
    const prev = mapaFuentes.get(fuente) ?? { asignado: 0, ejecutado: 0, rrhh: 0 };
    mapaFuentes.set(fuente, {
      asignado: prev.asignado + Number(r.presupuesto_planificado_clp ?? 0),
      ejecutado: prev.ejecutado + Number(r.presupuesto_ejecutado_clp ?? 0),
      rrhh:
        prev.rrhh +
        (String(r.tipo_gasto ?? '') === 'RRHH' ? Number(r.presupuesto_ejecutado_clp ?? 0) : 0),
    });
  }

  const movimientos = movRes.results ?? [];
  if (movimientos.length > 0) {
    // Recalcular ejecutado y RRHH desde movimientos reales
    for (const [, v] of mapaFuentes) {
      v.ejecutado = 0;
      v.rrhh = 0;
    }
    for (const m of movimientos) {
      const fuente = String(m.fuente);
      const monto = Number(m.monto_clp ?? 0);
      const prev = mapaFuentes.get(fuente) ?? { asignado: 0, ejecutado: 0, rrhh: 0 };
      mapaFuentes.set(fuente, {
        asignado: prev.asignado,
        ejecutado: prev.ejecutado + monto,
        rrhh: prev.rrhh + (String(m.tipo_gasto ?? '') === 'RRHH' ? monto : 0),
      });
    }
  }

  const balanceFuentes = Array.from(mapaFuentes.entries()).map(([fuente, v]) => ({
    fuente,
    asignado_clp: v.asignado,
    ejecutado_clp: v.ejecutado,
    saldo_clp: Math.max(0, v.asignado - v.ejecutado),
    ejecucion_pct: v.asignado > 0 ? Math.round((v.ejecutado / v.asignado) * 100) : 0,
    rrhh_clp: v.rrhh,
    rrhh_pct: v.ejecutado > 0 ? Math.round((v.rrhh / v.ejecutado) * 100) : 0,
  }));

  const gastosSinAccion = movimientos
    .filter((m) => m.accion_id === null || String(m.accion_id ?? '').trim() === '')
    .map((m) => ({
      id: String(m.id),
      fecha_egreso: String(m.fecha_egreso),
      fuente: String(m.fuente),
      monto_clp: Number(m.monto_clp),
      numero_documento: String(m.numero_documento_tributario),
      glosa: String(m.glosa),
    }));

  // Trayectoria DIA (agrupada por asignatura + nivel)
  const mapaDia = new Map<
    string,
    { asignatura: string; nivel: string; inicio: number | null; intermedio: number | null; cierre: number | null }
  >();
  for (const r of resApr.results ?? []) {
    const inst = String(r.instrumento);
    if (!inst.startsWith('DIA_')) continue;
    const key = `${String(r.asignatura)}::${String(r.nivel_evaluado)}`;
    const prev = mapaDia.get(key) ?? {
      asignatura: String(r.asignatura),
      nivel: String(r.nivel_evaluado),
      inicio: null,
      intermedio: null,
      cierre: null,
    };
    const val = Number(r.puntaje_o_logro_pct);
    if (inst === 'DIA_INICIO') prev.inicio = val;
    if (inst === 'DIA_INTERMEDIO') prev.intermedio = val;
    if (inst === 'DIA_CIERRE') prev.cierre = val;
    mapaDia.set(key, prev);
  }

  const trayectoriaDia = Array.from(mapaDia.values()).map((d) => ({
    asignatura: d.asignatura,
    nivel: d.nivel,
    dia_inicio_pct: d.inicio,
    dia_intermedio_pct: d.intermedio,
    dia_cierre_pct: d.cierre,
    variacion_pts:
      d.inicio !== null && d.cierre !== null
        ? Number((d.cierre - d.inicio).toFixed(1))
        : null,
  }));

  const eficienciaInterna = (efRes.results ?? []).map((e) => ({
    periodo: String(e.periodo_etiqueta ?? `MES_${e.mes}`),
    nivel_educativo: String(e.nivel_educativo ?? 'GENERAL'),
    matricula_inicial: Number(e.matricula_inicial ?? 0),
    matricula_final: Number(e.matricula_final ?? 0),
    retiros: Number(e.retiros ?? 0),
    asistencia_promedio_pct: Number(e.tasa_asistencia_pct ?? 0),
    inasistencia_grave_pct: Number(e.tasa_inasistencia_grave_pct ?? 0),
    aprobacion_pct: Number(e.tasa_aprobacion_proyectada_pct ?? 0),
    repitencia_pct: Number(e.tasa_repitencia_pct ?? 0),
  }));

  return {
    establecimiento_id: estab.id,
    rbd: estab.rbd,
    anio_escolar: anio.anio,
    origen: 'd1',
    balance_fuentes: balanceFuentes,
    gastos_sin_accion_pme: gastosSinAccion,
    proveedores_ate_pendientes_l20845: (ateRes.results ?? []).map((a) => ({
      rut_proveedor: String(a.rut_proveedor),
      razon_social: String(a.razon_social),
      registro_ate_vigente: Boolean(a.registro_ate_mineduc_vigente),
      declaracion_l20845: Boolean(a.declaracion_no_persona_relacionada_l20845),
    })),
    matriz_concrecion_dimensiones: construirMatrizDimensiones(acciones),
    trayectoria_dia: trayectoriaDia,
    eficiencia_interna: eficienciaInterna,
  };
}
