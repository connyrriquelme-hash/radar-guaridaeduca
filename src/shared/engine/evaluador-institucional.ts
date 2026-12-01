import type {
  AccionPmeSnapshot,
  AlertaRiesgoInstitucional,
  ContextoEvaluacionInstitucional,
  DimensionPme,
  NivelImplementacionMineduc,
  ObligacionNormativa,
  PerfilEstablecimiento,
  ResultadoEvaluacionInstitucional,
  ResumenDimensionPme,
} from '../contracts/radar-v2-contracts';

// =============================================================================
// PESOS DE CALIDAD DE EVIDENCIA (CONCRECIÓN REAL VS VERIFICADORES DE PAPEL)
// =============================================================================

export const FACTOR_CALIDAD_EVIDENCIA: Record<0 | 1 | 2 | 3, number> = {
  3: 1.0,  // Nivel 3: Evidencia de Impacto (mejora DIA/SIMCE, reducción brecha)
  2: 0.85, // Nivel 2: Evidencia de Implementación (pautas MBE, actas técnicas)
  1: 0.55, // Nivel 1: Trámite / Papel (listas de asistencia, facturas)
  0: 0.25, // Sin evidencia cargada
};

export const ETIQUETAS_DIMENSION_PME: Record<DimensionPme, string> = {
  GESTION_PEDAGOGICA: 'Gestión Pedagógica',
  LIDERAZGO: 'Liderazgo',
  CONVIVENCIA_ESCOLAR: 'Convivencia Escolar',
  GESTION_RECURSOS: 'Gestión de Recursos',
};

export function calcularNivelImplementacionMineduc(avancePct: number): NivelImplementacionMineduc {
  if (avancePct <= 0) return 'NO_IMPLEMENTADA';
  if (avancePct <= 25) return 'IMPLEMENTACION_INICIAL';
  if (avancePct <= 50) return 'IMPLEMENTACION_INTERMEDIA';
  if (avancePct <= 75) return 'IMPLEMENTACION_AVANZADA';
  return 'IMPLEMENTACION_COMPLETA';
}

export function calcularConcrecionRealAccion(accion: AccionPmeSnapshot): number {
  const factor = FACTOR_CALIDAD_EVIDENCIA[accion.evidencia_nivel_maximo];
  return Math.round(accion.avance_pedagogico_pct * factor);
}

// =============================================================================
// FILTRO DETERMINÍSTICO DE MATRIZ NORMATIVA POR PERFIL
// =============================================================================

export function filtrarMatrizNormativa(
  perfil: PerfilEstablecimiento,
  catalogo: ObligacionNormativa[]
): ObligacionNormativa[] {
  return catalogo.filter((norma) => {
    // 1. Dependencia
    if (perfil.dependencia === 'MUNICIPAL_SLEP' && !norma.aplica_municipal_slep) return false;
    if (perfil.dependencia === 'PARTICULAR_SUBVENCIONADO' && !norma.aplica_particular_subv) return false;
    if (perfil.dependencia === 'PARTICULAR_PAGADO' && !norma.aplica_particular_pagado) return false;
    if (perfil.dependencia === 'ADM_DELEGADA' && !norma.aplica_adm_delegada) return false;

    // 2. Niveles educativos
    if (norma.requiere_parvularia && !perfil.imparte_parvularia) return false;
    if (norma.requiere_basica_o_media && !(perfil.imparte_basica || perfil.imparte_media)) return false;

    // 3. Regímenes y programas
    if (norma.requiere_sep && !perfil.tiene_convenio_sep) return false;
    if (norma.requiere_pie && !perfil.tiene_pie) return false;
    if (norma.requiere_compras_publicas && !perfil.sujeto_compras_publicas) return false;
    if (
      norma.requiere_financiamiento_compartido &&
      !perfil.tiene_cobro_financiamiento_compartido
    ) {
      return false;
    }

    return true;
  });
}

// =============================================================================
// MOTOR DETERMINÍSTICO PRINCIPAL: evaluarSaludInstitucional
// =============================================================================

export function evaluarSaludInstitucional(
  ctx: ContextoEvaluacionInstitucional,
  catalogoNormativo: ObligacionNormativa[]
): ResultadoEvaluacionInstitucional {
  const utmClp = ctx.utm_referencia_clp;
  const normasAplicables = filtrarMatrizNormativa(ctx.perfil, catalogoNormativo);
  const mapaNormas = new Map(normasAplicables.map((n) => [n.codigo, n]));
  const mapaCumplimiento = new Map(ctx.cumplimiento_normas.map((c) => [c.codigo_norma, c]));

  const alertas: AlertaRiesgoInstitucional[] = [];
  const exposicionPorNorma = new Map<string, { utm_min: number; utm_max: number }>();

  const registrarExposicion = (codigoNorma: string, utmMin: number, utmMax: number) => {
    const previa = exposicionPorNorma.get(codigoNorma);
    if (!previa || utmMax > previa.utm_max) {
      exposicionPorNorma.set(codigoNorma, { utm_min: utmMin, utm_max: utmMax });
    }
  };

  // ---------------------------------------------------------------------------
  // 1. CÁLCULO DE CONCRECIÓN REAL PME Y RESUMEN POR DIMENSIÓN
  // ---------------------------------------------------------------------------
  const dimensionesOrden: DimensionPme[] = [
    'GESTION_PEDAGOGICA',
    'LIDERAZGO',
    'CONVIVENCIA_ESCOLAR',
    'GESTION_RECURSOS',
  ];

  const dimensionesPme: ResumenDimensionPme[] = dimensionesOrden.map((dim) => {
    const accionesDim = ctx.acciones_pme.filter((a) => a.dimension === dim);
    const planificado = accionesDim.reduce((acc, a) => acc + a.presupuesto_planificado_clp, 0);
    const ejecutado = accionesDim.reduce((acc, a) => acc + a.presupuesto_ejecutado_clp, 0);
    const avanceFisico =
      accionesDim.length > 0
        ? Math.round(
            accionesDim.reduce((acc, a) => acc + a.avance_pedagogico_pct, 0) / accionesDim.length
          )
        : 0;
    const concrecionReal =
      accionesDim.length > 0
        ? Math.round(
            accionesDim.reduce((acc, a) => acc + calcularConcrecionRealAccion(a), 0) /
              accionesDim.length
          )
        : 0;

    return {
      dimension: dim,
      etiqueta: ETIQUETAS_DIMENSION_PME[dim],
      cantidad_acciones: accionesDim.length,
      presupuesto_planificado_clp: planificado,
      presupuesto_ejecutado_clp: ejecutado,
      ejecucion_financiera_pct: planificado > 0 ? Math.round((ejecutado / planificado) * 100) : 0,
      avance_fisico_pct: avanceFisico,
      concrecion_real_pct: concrecionReal,
    };
  });

  const totalPlanificado = ctx.acciones_pme.reduce((s, a) => s + a.presupuesto_planificado_clp, 0);
  const totalEjecutado = ctx.acciones_pme.reduce((s, a) => s + a.presupuesto_ejecutado_clp, 0);
  const ejecucionFinancieraGlobal =
    totalPlanificado > 0 ? Math.round((totalEjecutado / totalPlanificado) * 100) : 0;

  const avancePedagogicoBruto =
    ctx.acciones_pme.length > 0
      ? Math.round(
          ctx.acciones_pme.reduce((s, a) => s + a.avance_pedagogico_pct, 0) / ctx.acciones_pme.length
        )
      : 0;

  const indiceConcrecionReal =
    ctx.acciones_pme.length > 0
      ? Math.round(
          ctx.acciones_pme.reduce((s, a) => s + calcularConcrecionRealAccion(a), 0) /
            ctx.acciones_pme.length
        )
      : 0;

  // ---------------------------------------------------------------------------
  // 2. ALERTAS PME Y FINANZAS SIE
  // ---------------------------------------------------------------------------

  // 2A. Descalce SIE: gastos sin acción PME vinculada
  if (
    ctx.movimientos_sie_sin_accion_pme_count > 0 &&
    ctx.perfil.dependencia !== 'PARTICULAR_PAGADO'
  ) {
    const norma = mapaNormas.get('FIN-REND-SIE-SEP');
    const utmMin = norma?.utm_min ?? 501;
    const utmMax = norma?.utm_max ?? 1000;
    registrarExposicion('FIN-REND-SIE-SEP', utmMin, utmMax);
    alertas.push({
      id: 'ALT-DESCALCE-SIE',
      codigo_regla: 'DESCALCE_SIE_SIN_ACCION_PME',
      titulo: 'Descalce SIE: Egresos sin acción PME imputada',
      descripcion: `Se detectan ${ctx.movimientos_sie_sin_accion_pme_count} movimiento(s) por $${ctx.movimientos_sie_sin_accion_pme_clp.toLocaleString('es-CL')} CLP sin vinculación a una acción PME vigente. Riesgo de observación o reintegro en Rendición SIE.`,
      severidad: 'CRITICA',
      cargo_responsable: 'FINANZAS',
      norma_codigo: 'FIN-REND-SIE-SEP',
      utm_min: utmMin,
      utm_max: utmMax,
      clp_max_estimado: utmMax * utmClp,
      accion_sugerida:
        'Vincular cada documento tributario a su acción PME habilitada o reclasificar el gasto a recursos propios antes del cierre de rendición SIE.',
    });
  }

  // 2B. Ilusión de concreción (>= 80% gastado y < 50% avance pedagógico)
  for (const accion of ctx.acciones_pme) {
    const pctFin =
      accion.presupuesto_planificado_clp > 0
        ? Math.round((accion.presupuesto_ejecutado_clp / accion.presupuesto_planificado_clp) * 100)
        : 0;

    if (pctFin >= 80 && accion.avance_pedagogico_pct < 50) {
      const utmMin = ctx.perfil.dependencia === 'PARTICULAR_PAGADO' ? 0 : 51;
      const utmMax = ctx.perfil.dependencia === 'PARTICULAR_PAGADO' ? 0 : 500;
      if (utmMax > 0) registrarExposicion(`ILUSION-${accion.codigo_accion}`, utmMin, utmMax);

      alertas.push({
        id: `ALT-ILUSION-${accion.id}`,
        codigo_regla: 'ILUSION_CONCRECION_PME',
        titulo: `Ilusión de concreción en ${accion.codigo_accion}`,
        descripcion: `"${accion.nombre}" presenta ${pctFin}% de ejecución financiera pero solo ${accion.avance_pedagogico_pct}% de avance pedagógico efectivo.`,
        severidad: 'ALTA',
        cargo_responsable: accion.cargo_responsable,
        norma_codigo: ctx.perfil.tiene_convenio_sep ? 'FIN-REND-SIE-SEP' : null,
        utm_min: utmMin,
        utm_max: utmMax,
        clp_max_estimado: utmMax * utmClp,
        accion_sugerida:
          'Auditar cumplimiento de hitos pedagógicos con UTP y levantar plan remedial con verificadores de implementación (Nivel 2/3).',
      });
    }

    // 2C. Verificadores de papel (avance >= 50% con evidencia Nivel 0 o 1)
    if (accion.avance_pedagogico_pct >= 50 && accion.evidencia_nivel_maximo <= 1) {
      alertas.push({
        id: `ALT-PAPEL-${accion.id}`,
        codigo_regla: 'VERIFICADOR_DE_PAPEL',
        titulo: `Verificador de papel en ${accion.codigo_accion}`,
        descripcion: `"${accion.nombre}" declara ${accion.avance_pedagogico_pct}% de avance pero solo posee evidencia Nivel ${accion.evidencia_nivel_maximo} (${accion.evidencias_resumen}). Su concreción real cae a ${calcularConcrecionRealAccion(accion)}%.`,
        severidad: 'MEDIA',
        cargo_responsable: 'UTP',
        norma_codigo: null,
        utm_min: 0,
        utm_max: 0,
        clp_max_estimado: 0,
        accion_sugerida:
          'Sustituir listas de asistencia o boletas por pautas de observación de aula MBE (Nivel 2) o análisis de resultados DIA/cobertura (Nivel 3).',
      });
    }
  }

  // 2D. Subejecución crítica SEP / PIE según mes escolar
  if (ctx.perfil.tiene_convenio_sep || ctx.perfil.tiene_pie) {
    const fuentesSubv = ctx.acciones_pme.filter(
      (a) => a.fuente_financiamiento === 'SEP' || a.fuente_financiamiento === 'PIE'
    );
    const planSubv = fuentesSubv.reduce((s, a) => s + a.presupuesto_planificado_clp, 0);
    const ejecSubv = fuentesSubv.reduce((s, a) => s + a.presupuesto_ejecutado_clp, 0);
    const pctSubv = planSubv > 0 ? Math.round((ejecSubv / planSubv) * 100) : 100;

    // Umbral dinámico según mes del año escolar
    const umbralEsperado =
      ctx.mes_escolar >= 11 ? 75 : ctx.mes_escolar >= 8 ? 55 : ctx.mes_escolar >= 6 ? 35 : 0;

    if (umbralEsperado > 0 && pctSubv < umbralEsperado) {
      const utmMin = 51;
      const utmMax = 500;
      registrarExposicion('SUBEJECUCION-SEP-PIE', utmMin, utmMax);
      alertas.push({
        id: 'ALT-SUBEJECUCION-SEP-PIE',
        codigo_regla: 'SUBEJECUCION_CRITICA_SEP_PIE',
        titulo: `Subejecución crítica SEP/PIE al mes ${ctx.mes_escolar}`,
        descripcion: `La ejecución acumulada SEP/PIE es de ${pctSubv}% frente a un mínimo esperado de ${umbralEsperado}% para el mes ${ctx.mes_escolar}. Riesgo de saldos ociosos y objeción de uso de recursos.`,
        severidad: ctx.mes_escolar >= 10 ? 'CRITICA' : 'ALTA',
        cargo_responsable: 'FINANZAS',
        norma_codigo: 'FIN-REND-SIE-SEP',
        utm_min: utmMin,
        utm_max: utmMax,
        clp_max_estimado: utmMax * utmClp,
        accion_sugerida:
          'Acelerar órdenes de compra y contrataciones pedagógicas vinculadas al PME o ajustar reprogramación presupuestaria con el Sostenedor.',
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 3. RELOJES LEGALES LEY 21.809 Y CIRCULAR 482/860
  // ---------------------------------------------------------------------------
  for (const proto of ctx.protocolos_activos) {
    if (proto.estado === 'CERRADO') continue;

    const problemas: string[] = [];
    if (!proto.medida_proteccion_dia_1) {
      problemas.push('Sin medida de protección registrada en el Día 1');
    }
    if (proto.tiene_suspension_cautelar && proto.dias_habiles_suspension > 15) {
      problemas.push(`Suspensión cautelar de ${proto.dias_habiles_suspension} días hábiles excede tope legal de 15 días`);
    }
    if (proto.tiene_suspension_cautelar && !proto.monitoreo_pedagogico_suspension) {
      problemas.push('Suspensión cautelar sin monitoreo pedagógico activo');
    }
    if (proto.dias_transcurridos_investigacion > 60) {
      problemas.push(`Investigación acumula ${proto.dias_transcurridos_investigacion} días (excede máximo de 2 meses)`);
    }
    if (proto.es_expulsion_o_cancelacion && !proto.notificado_sie_seremi_5_dias) {
      problemas.push('Expulsión/cancelación sin notificación a SIE/SEREMI dentro de 5 días hábiles');
    }

    if (problemas.length > 0) {
      const utmMin = 501;
      const utmMax = 1000;
      registrarExposicion('LEY-21809-DEBIDO-PROC', utmMin, utmMax);
      alertas.push({
        id: `ALT-PROTO-${proto.id}`,
        codigo_regla: 'RELOJ_VENCIDO_LEY_21809',
        titulo: `Incumplimiento de reloj legal en caso ${proto.codigo_caso_anonimo}`,
        descripcion: `${problemas.join('. ')}.`,
        severidad: 'CRITICA',
        cargo_responsable: 'CONVIVENCIA',
        norma_codigo: 'LEY-21809-DEBIDO-PROC',
        utm_min: utmMin,
        utm_max: utmMax,
        clp_max_estimado: utmMax * utmClp,
        accion_sugerida:
          'Regularizar de inmediato garantía de debido proceso, levantar acta de medida de protección / plan pedagógico y notificar a SIE/SEREMI si corresponde.',
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 4. GOBERNANZA: COORDINADOR DE CONVIVENCIA EXCLUSIVO Y CONSEJO ESCOLAR
  // ---------------------------------------------------------------------------
  if (!ctx.coordinador_convivencia_exclusivo) {
    const utmMin = 501;
    const utmMax = 1000;
    registrarExposicion('LEY-21809-COORD-EXCL', utmMin, utmMax);
    alertas.push({
      id: 'ALT-COORD-NO-EXCLUSIVO',
      codigo_regla: 'COORDINADOR_CONVIVENCIA_NO_EXCLUSIVO',
      titulo: 'Coordinador de Convivencia sin dedicación exclusiva (Ley 21.809)',
      descripcion:
        'El establecimiento no registra Coordinador de Convivencia Educativa con dedicación exclusiva en su dotación vigente.',
      severidad: 'CRITICA',
      cargo_responsable: 'DIRECCION',
      norma_codigo: 'LEY-21809-COORD-EXCL',
      utm_min: utmMin,
      utm_max: utmMax,
      clp_max_estimado: utmMax * utmClp,
      accion_sugerida:
        'Adecuar contrato y distribución horaria del Coordinador de Convivencia para asegurar dedicación exclusiva conforme a la Ley 21.809.',
    });
  }

  // Consejo Escolar (Decreto 24 — mínimo 4 sesiones anuales para subvencionados / SLEP / Adm Delegada)
  if (mapaNormas.has('GOB-CONSEJO-ESC')) {
    const minimoPorMes =
      ctx.mes_escolar >= 11 ? 4 : ctx.mes_escolar >= 9 ? 3 : ctx.mes_escolar >= 6 ? 2 : ctx.mes_escolar >= 4 ? 1 : 0;

    if (ctx.sesiones_consejo_escolar_realizadas < minimoPorMes) {
      const utmMin = 51;
      const utmMax = 500;
      registrarExposicion('GOB-CONSEJO-ESC', utmMin, utmMax);
      alertas.push({
        id: 'ALT-CONSEJO-ESCOLAR',
        codigo_regla: 'CONSEJO_ESCOLAR_INSUFICIENTE',
        titulo: 'Sesiones de Consejo Escolar bajo el mínimo legal (D.24)',
        descripcion: `Al mes ${ctx.mes_escolar} se registran ${ctx.sesiones_consejo_escolar_realizadas} sesión(es) de Consejo Escolar frente a un avance mínimo esperado de ${minimoPorMes} (meta anual: 4 sesiones).`,
        severidad: ctx.mes_escolar >= 10 ? 'ALTA' : 'MEDIA',
        cargo_responsable: 'DIRECCION',
        norma_codigo: 'GOB-CONSEJO-ESC',
        utm_min: utmMin,
        utm_max: utmMax,
        clp_max_estimado: utmMax * utmClp,
        accion_sugerida:
          'Convocar sesión ordinaria de Consejo Escolar con citación formal y cargar acta firmada por todos los estamentos.',
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 5. CONTROL PIE DECRETO 170 (TOPES 2 NEEP / 5 NEET + FUDEI VENCIDOS)
  // ---------------------------------------------------------------------------
  if (ctx.perfil.tiene_pie) {
    for (const curso of ctx.cursos_pie) {
      const sobrecupoNeep = curso.cantidad_neep > 2 && !curso.resolucion_excepcional_secreduc;
      const sobrecupoNeet = curso.cantidad_neet > 5 && !curso.resolucion_excepcional_secreduc;
      const tieneFudeiVencidos = curso.fudei_vencidos > 0;

      if (sobrecupoNeep || sobrecupoNeet || tieneFudeiVencidos) {
        const detalles: string[] = [];
        if (sobrecupoNeep) detalles.push(`${curso.cantidad_neep} NEEP (tope legal: 2)`);
        if (sobrecupoNeet) detalles.push(`${curso.cantidad_neet} NEET (tope legal: 5)`);
        if (tieneFudeiVencidos) detalles.push(`${curso.fudei_vencidos} FUDEI vencido(s)`);

        const utmMin = 501;
        const utmMax = 1000;
        registrarExposicion('DEC-170-PIE-FUDEI', utmMin, utmMax);
        alertas.push({
          id: `ALT-PIE-${curso.id}`,
          codigo_regla: 'PIE_D170_SOBRECUPO_O_FUDEI',
          titulo: `Alerta PIE D.170 en curso ${curso.curso_codigo}`,
          descripcion: `Se detecta irregularidad D.170 en ${curso.curso_codigo}: ${detalles.join(' y ')}. Riesgo de objeción de subvención PIE.`,
          severidad: 'CRITICA',
          cargo_responsable: 'PIE',
          norma_codigo: 'DEC-170-PIE-FUDEI',
          utm_min: utmMin,
          utm_max: utmMax,
          clp_max_estimado: utmMax * utmClp,
          accion_sugerida:
            'Solicitar resolución excepcional a SECREDUC para sobrecupos y actualizar de inmediato evaluaciones diagnósticas FUDEI en plataforma PIE.',
        });
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 6. CUMPLIMIENTO NORMATIVO DIRECTO Y EXPOSICIÓN UTM ACUMULADA
  // ---------------------------------------------------------------------------
  let cumplidasCount = 0;
  for (const norma of normasAplicables) {
    const estado = mapaCumplimiento.get(norma.codigo);
    if (estado?.estado === 'CUMPLE') {
      cumplidasCount += 1;
    } else if (estado?.estado === 'INCUMPLIMIENTO') {
      registrarExposicion(norma.codigo, norma.utm_min, norma.utm_max);
      // Evitar duplicar alerta si ya existe una regla operativa específica para esa norma
      const yaAlertada = alertas.some((a) => a.norma_codigo === norma.codigo);
      if (!yaAlertada) {
        alertas.push({
          id: `ALT-NORMA-${norma.codigo}`,
          codigo_regla: 'INCUMPLIMIENTO_NORMATIVO_DIRECTO',
          titulo: `Incumplimiento: ${norma.titulo}`,
          descripcion: `${norma.cuerpo_legal}. Criterio SIE: ${norma.criterio_fiscalizacion_sie}`,
          severidad:
            norma.severidad_sie === 'GRAVE'
              ? 'CRITICA'
              : norma.severidad_sie === 'MENOS_GRAVE'
                ? 'ALTA'
                : 'MEDIA',
          cargo_responsable: norma.cargo_responsable,
          norma_codigo: norma.codigo,
          utm_min: norma.utm_min,
          utm_max: norma.utm_max,
          clp_max_estimado: norma.utm_max * utmClp,
          accion_sugerida: `Subsanar verificador normativo antes de fiscalización SIE (${norma.severidad_sie}).`,
        });
      }
    }
  }

  const cumplimientoNormativoPct =
    normasAplicables.length > 0
      ? Math.round((cumplidasCount / normasAplicables.length) * 100)
      : 100;

  let exposicionUtmMin = 0;
  let exposicionUtmMax = 0;
  for (const exp of exposicionPorNorma.values()) {
    exposicionUtmMin += exp.utm_min;
    exposicionUtmMax += exp.utm_max;
  }

  // Ordenar alertas: CRITICA -> ALTA -> MEDIA, luego mayor exposición UTM
  const ordenSev: Record<AlertaRiesgoInstitucional['severidad'], number> = {
    CRITICA: 0,
    ALTA: 1,
    MEDIA: 2,
  };
  alertas.sort((a, b) => ordenSev[a.severidad] - ordenSev[b.severidad] || b.utm_max - a.utm_max);

  const tieneCriticas = alertas.some((a) => a.severidad === 'CRITICA');
  const semaforoGlobal: ResultadoEvaluacionInstitucional['semaforo_global'] =
    tieneCriticas || indiceConcrecionReal < 50 || cumplimientoNormativoPct < 70
      ? 'ROJO'
      : alertas.length > 0 || indiceConcrecionReal < 75 || cumplimientoNormativoPct < 88
        ? 'AMBAR'
        : 'VERDE';

  return {
    establecimiento_id: ctx.perfil.id,
    rbd: ctx.perfil.rbd,
    mes_escolar: ctx.mes_escolar,
    utm_referencia_clp: utmClp,
    indice_concrecion_real_pct: indiceConcrecionReal,
    avance_pedagogico_bruto_pct: avancePedagogicoBruto,
    ejecucion_financiera_global_pct: ejecucionFinancieraGlobal,
    cumplimiento_normativo_pct: cumplimientoNormativoPct,
    obligaciones_aplicables_count: normasAplicables.length,
    obligaciones_cumplidas_count: cumplidasCount,
    exposicion_sie_utm_min: exposicionUtmMin,
    exposicion_sie_utm_max: exposicionUtmMax,
    exposicion_sie_clp_min: exposicionUtmMin * utmClp,
    exposicion_sie_clp_max: exposicionUtmMax * utmClp,
    dimensiones_pme: dimensionesPme,
    alertas,
    semaforo_global: semaforoGlobal,
  };
}
