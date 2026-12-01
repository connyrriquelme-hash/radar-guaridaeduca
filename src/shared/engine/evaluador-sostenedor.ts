import {
  ResumenSostenedorSchema,
  type BrechaSistemicaRed,
  type EstablecimientoRedSnapshot,
  type NivelRiesgoRed,
  type ObligacionNormativa,
  type ResumenSostenedor,
  type SeveridadSie,
} from '../contracts/radar-v2-contracts';
import type { EntradaCohorteRed } from '../data/demo-establecimientos';
import { evaluarSaludInstitucional } from './evaluador-institucional';

export interface UltimaAuditoriaResumen {
  fecha: string;
  coherencia_global: number;
  exposicion_utm: number;
}

function calcularNivelRiesgo(params: {
  exposicionUtm: number;
  alertasCriticas: number;
  concrecionReal: number;
}): NivelRiesgoRed {
  if (params.exposicionUtm >= 2000 || params.alertasCriticas >= 3 || params.concrecionReal < 50) {
    return 'CRITICO';
  }
  if (params.exposicionUtm >= 1000 || params.alertasCriticas >= 1 || params.concrecionReal < 65) {
    return 'ALTO';
  }
  if (params.exposicionUtm > 0 || params.concrecionReal < 80) {
    return 'MODERADO';
  }
  return 'BAJO';
}

export function construirResumenSostenedor(params: {
  entradas: EntradaCohorteRed[];
  catalogo: ObligacionNormativa[];
  mesEscolar: number;
  modoDatos: 'd1' | 'mixto' | 'demo';
  auditoriasPorEstabId?: Map<string, UltimaAuditoriaResumen>;
}): ResumenSostenedor {
  const { entradas, catalogo, mesEscolar, modoDatos, auditoriasPorEstabId } = params;
  const mapaNormas = new Map(catalogo.map((n) => [n.codigo, n]));

  const establecimientos: EstablecimientoRedSnapshot[] = [];
  const mapaBrechas = new Map<
    string,
    {
      codigo_norma: string;
      titulo: string;
      establecimientosSet: Set<string>;
      severidad: SeveridadSie;
      exposicion_utm_acumulada: number;
    }
  >();

  let matriculaTotal = 0;
  let sumaConcrecion = 0;
  let sumaDeclarado = 0;
  let sumaCumplimiento = 0;
  let sumaFinanciera = 0;
  let exposicionUtmTotal = 0;
  let exposicionClpTotal = 0;
  let alertasCriticasTotales = 0;
  let egresosSinPmeTotalClp = 0;

  for (const entrada of entradas) {
    const ctx = { ...entrada.contexto, mes_escolar: mesEscolar };
    const ev = evaluarSaludInstitucional(ctx, catalogo);
    const alertasCriticas = ev.alertas.filter((a) => a.severidad === 'CRITICA').length;

    const nivelRiesgo = calcularNivelRiesgo({
      exposicionUtm: ev.exposicion_sie_utm_max,
      alertasCriticas,
      concrecionReal: ev.indice_concrecion_real_pct,
    });

    const ultAud = auditoriasPorEstabId?.get(ctx.perfil.id) ?? null;

    establecimientos.push({
      id: ctx.perfil.id,
      rbd: ctx.perfil.rbd,
      nombre: ctx.perfil.nombre,
      comuna: ctx.perfil.comuna,
      dependencia: ctx.perfil.dependencia,
      matricula: ctx.perfil.matricula_actual,
      origen: entrada.origen,
      perfil_demo_id: entrada.perfil_demo_id,
      nivel_riesgo: nivelRiesgo,
      concrecion_real: ev.indice_concrecion_real_pct,
      avance_declarado: ev.avance_pedagogico_bruto_pct,
      cumplimiento_normativo: ev.cumplimiento_normativo_pct,
      ejecucion_financiera: ev.ejecucion_financiera_global_pct,
      exposicion_utm: ev.exposicion_sie_utm_max,
      exposicion_clp: ev.exposicion_sie_clp_max,
      alertas_criticas: alertasCriticas,
      alertas_totales: ev.alertas.length,
      ultima_auditoria_ia: ultAud,
    });

    matriculaTotal += ctx.perfil.matricula_actual;
    sumaConcrecion += ev.indice_concrecion_real_pct;
    sumaDeclarado += ev.avance_pedagogico_bruto_pct;
    sumaCumplimiento += ev.cumplimiento_normativo_pct;
    sumaFinanciera += ev.ejecucion_financiera_global_pct;
    exposicionUtmTotal += ev.exposicion_sie_utm_max;
    exposicionClpTotal += ev.exposicion_sie_clp_max;
    alertasCriticasTotales += alertasCriticas;
    egresosSinPmeTotalClp += ctx.movimientos_sie_sin_accion_pme_clp;

    // Acumular brechas sistémicas por código normativo (deduplicando norma por establecimiento)
    const normasContadasEnColegio = new Set<string>();
    for (const alerta of ev.alertas) {
      if (!alerta.norma_codigo || normasContadasEnColegio.has(alerta.norma_codigo)) continue;
      normasContadasEnColegio.add(alerta.norma_codigo);

      const normaInfo = mapaNormas.get(alerta.norma_codigo);
      const sev: SeveridadSie =
        normaInfo?.severidad_sie ??
        (alerta.severidad === 'CRITICA'
          ? 'GRAVE'
          : alerta.severidad === 'ALTA'
            ? 'MENOS_GRAVE'
            : 'LEVE');

      const prev = mapaBrechas.get(alerta.norma_codigo);
      if (prev) {
        prev.establecimientosSet.add(ctx.perfil.id);
        prev.exposicion_utm_acumulada += alerta.utm_max;
      } else {
        mapaBrechas.set(alerta.norma_codigo, {
          codigo_norma: alerta.norma_codigo,
          titulo: normaInfo?.titulo ?? alerta.titulo,
          establecimientosSet: new Set([ctx.perfil.id]),
          severidad: sev,
          exposicion_utm_acumulada: alerta.utm_max,
        });
      }
    }
  }

  // Ordenar establecimientos: mayor exposición UTM primero, luego menor concreción real
  establecimientos.sort(
    (a, b) => b.exposicion_utm - a.exposicion_utm || a.concrecion_real - b.concrecion_real
  );

  const brechasSistemicas: BrechaSistemicaRed[] = Array.from(mapaBrechas.values())
    .map((b) => ({
      codigo_norma: b.codigo_norma,
      titulo: b.titulo,
      cantidad_establecimientos: b.establecimientosSet.size,
      severidad: b.severidad,
      exposicion_utm_acumulada: b.exposicion_utm_acumulada,
    }))
    .sort(
      (a, b) =>
        b.cantidad_establecimientos - a.cantidad_establecimientos ||
        b.exposicion_utm_acumulada - a.exposicion_utm_acumulada
    );

  const n = establecimientos.length || 1;

  return ResumenSostenedorSchema.parse({
    mes_escolar: mesEscolar,
    modo_datos: modoDatos,
    resumen_red: {
      total_establecimientos: establecimientos.length,
      matricula_total: matriculaTotal,
      concrecion_real_promedio: Math.round(sumaConcrecion / n),
      avance_declarado_promedio: Math.round(sumaDeclarado / n),
      cumplimiento_normativo_promedio: Math.round(sumaCumplimiento / n),
      exposicion_utm_total: exposicionUtmTotal,
      exposicion_clp_total: exposicionClpTotal,
      alertas_criticas_totales: alertasCriticasTotales,
      ejecucion_financiera_promedio: Math.round(sumaFinanciera / n),
      egresos_sin_pme_total_clp: egresosSinPmeTotalClp,
    },
    establecimientos,
    brechas_sistemicas: brechasSistemicas,
  });
}
