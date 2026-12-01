import {
  HistorialAuditoriasResponseSchema,
  type AuditoriaHistorialItem,
  type ComparacionAuditoriaReciente,
  type HistorialAuditoriasResponse,
} from '../contracts/radar-v2-contracts';
import { UTM_REFERENCIA_CL_2026 } from '../data/demo-establecimientos';

export function calcularComparacionReciente(
  auditoriasOrdenadas: AuditoriaHistorialItem[]
): ComparacionAuditoriaReciente | null {
  if (auditoriasOrdenadas.length < 2) return null;
  const anterior = auditoriasOrdenadas[auditoriasOrdenadas.length - 2];
  const actual = auditoriasOrdenadas[auditoriasOrdenadas.length - 1];

  const utmMitigadasAcumuladas = auditoriasOrdenadas.reduce(
    (s, a) => s + a.exposicion_utm_mitigada,
    0
  );
  const tasaSubsanacionPct =
    actual.hallazgos_totales > 0
      ? Math.round((actual.hallazgos_subsanados / actual.hallazgos_totales) * 100)
      : 0;

  return {
    fecha_anterior: anterior.fecha_iso,
    fecha_actual: actual.fecha_iso,
    delta_coherencia_global: actual.coherencia_global - anterior.coherencia_global,
    delta_cumplimiento_normativo: actual.cumplimiento_normativo - anterior.cumplimiento_normativo,
    delta_coherencia_inclusiva: actual.coherencia_inclusiva - anterior.coherencia_inclusiva,
    delta_exposicion_utm: actual.exposicion_utm_vigente - anterior.exposicion_utm_vigente,
    utm_mitigadas_acumuladas: utmMitigadasAcumuladas,
    tasa_subsanacion_pct: tasaSubsanacionPct,
  };
}

export function construirSerieHistoricaDemo(
  establecimientoId: string,
  utmClp = UTM_REFERENCIA_CL_2026
): AuditoriaHistorialItem[] {
  const esPagado = establecimientoId.includes('pag');
  const esSubv = establecimientoId.includes('subv');

  const baseCoherencia = esPagado ? 74 : esSubv ? 66 : 54;
  const baseCumpl = esPagado ? 72 : esSubv ? 60 : 48;
  const baseIncl = esPagado ? 78 : esSubv ? 70 : 62;
  const baseUtm = esPagado ? 1500 : esSubv ? 2500 : 3500;

  const corte1UtmVig = baseUtm;
  const corte2UtmIni = Math.max(500, baseUtm - 500);
  const corte2UtmMit = 500;
  const corte2UtmVig = Math.max(0, corte2UtmIni - corte2UtmMit);

  const corte3UtmIni = Math.max(500, baseUtm - 1000);
  const corte3UtmMit = Math.min(corte3UtmIni, esPagado ? 500 : 1000);
  const corte3UtmVig = Math.max(0, corte3UtmIni - corte3UtmMit);

  return [
    {
      id: `demo-hist-${establecimientoId}-mar`,
      fecha_iso: '2026-03-18',
      etiqueta_corte: 'Marzo — Diagnóstico Inicial',
      mes_escolar: 3,
      proveedor_ia: 'groq/openai/gpt-oss-120b',
      coherencia_global: baseCoherencia,
      cumplimiento_normativo: baseCumpl,
      coherencia_inclusiva: baseIncl,
      exposicion_utm_inicial: baseUtm,
      exposicion_utm_vigente: corte1UtmVig,
      exposicion_utm_mitigada: 0,
      exposicion_clp_vigente: corte1UtmVig * utmClp,
      hallazgos_totales: esPagado ? 4 : 7,
      hallazgos_criticos: esPagado ? 1 : 3,
      hallazgos_subsanados: 0,
      origen: 'demo',
    },
    {
      id: `demo-hist-${establecimientoId}-jul`,
      fecha_iso: '2026-07-10',
      etiqueta_corte: 'Julio — Revisión Semestral',
      mes_escolar: 7,
      proveedor_ia: 'groq/openai/gpt-oss-120b',
      coherencia_global: Math.min(96, baseCoherencia + 11),
      cumplimiento_normativo: Math.min(96, baseCumpl + 13),
      coherencia_inclusiva: Math.min(96, baseIncl + 9),
      exposicion_utm_inicial: corte2UtmIni,
      exposicion_utm_vigente: corte2UtmVig,
      exposicion_utm_mitigada: corte2UtmMit,
      exposicion_clp_vigente: corte2UtmVig * utmClp,
      hallazgos_totales: esPagado ? 3 : 6,
      hallazgos_criticos: esPagado ? 1 : 2,
      hallazgos_subsanados: esPagado ? 1 : 2,
      origen: 'demo',
    },
    {
      id: `demo-hist-${establecimientoId}-act`,
      fecha_iso: '2026-09-22',
      etiqueta_corte: 'Septiembre — Auditoría Reciente',
      mes_escolar: 9,
      proveedor_ia: 'groq/openai/gpt-oss-120b',
      coherencia_global: Math.min(98, baseCoherencia + 20),
      cumplimiento_normativo: Math.min(98, baseCumpl + 24),
      coherencia_inclusiva: Math.min(98, baseIncl + 16),
      exposicion_utm_inicial: corte3UtmIni,
      exposicion_utm_vigente: corte3UtmVig,
      exposicion_utm_mitigada: corte3UtmMit,
      exposicion_clp_vigente: corte3UtmVig * utmClp,
      hallazgos_totales: esPagado ? 3 : 5,
      hallazgos_criticos: esPagado ? 0 : 1,
      hallazgos_subsanados: esPagado ? 2 : 3,
      origen: 'demo',
    },
  ];
}

export function ensamblarHistorialAuditorias(params: {
  establecimientoId: string;
  auditoriasD1: AuditoriaHistorialItem[];
  utmClp?: number;
}): HistorialAuditoriasResponse {
  const { establecimientoId, auditoriasD1, utmClp = UTM_REFERENCIA_CL_2026 } = params;

  let auditoriasFinales: AuditoriaHistorialItem[];
  let modoDatos: 'd1' | 'mixto' | 'demo';

  if (auditoriasD1.length >= 2) {
    auditoriasFinales = [...auditoriasD1].sort((a, b) => a.fecha_iso.localeCompare(b.fecha_iso));
    modoDatos = 'd1';
  } else if (auditoriasD1.length === 1) {
    const demoPrevias = construirSerieHistoricaDemo(establecimientoId, utmClp).slice(0, 2);
    auditoriasFinales = [...demoPrevias, auditoriasD1[0]].sort((a, b) =>
      a.fecha_iso.localeCompare(b.fecha_iso)
    );
    modoDatos = 'mixto';
  } else {
    auditoriasFinales = construirSerieHistoricaDemo(establecimientoId, utmClp);
    modoDatos = 'demo';
  }

  return HistorialAuditoriasResponseSchema.parse({
    establecimiento_id: establecimientoId,
    modo_datos: modoDatos,
    auditorias: auditoriasFinales,
    comparacion_reciente: calcularComparacionReciente(auditoriasFinales),
  });
}
