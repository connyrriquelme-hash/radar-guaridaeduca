import type {
  ContextoEvaluacionInstitucional,
  PerfilEstablecimiento,
  ResumenSostenedor,
} from '../contracts/radar-v2-contracts';
import {
  calcularConcrecionRealAccion,
  calcularNivelImplementacionMineduc,
  ETIQUETAS_DIMENSION_PME,
  FACTOR_CALIDAD_EVIDENCIA,
} from '../engine/evaluador-institucional';

// =============================================================================
// EXPORTADOR CSV COMPATIBLE CON EXCEL ESPAÑOL CHILE (UTF-8 BOM + ';')
// Incluye sanitización contra CSV Formula Injection (=, +, -, @, \t, \r)
// =============================================================================

export function escaparCeldaCsv(valor: string | number | null | undefined): string {
  if (valor === null || valor === undefined) return '';
  let texto = String(valor)
    .replace(/\r?\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Protección contra CSV Formula Injection (OWASP)
  if (/^[=+\-@\t\r]/.test(texto)) {
    texto = `'${texto}`;
  }

  if (texto.includes(';') || texto.includes(',') || texto.includes('"') || texto.includes('\n')) {
    return `"${texto.replace(/"/g, '""')}"`;
  }
  return texto;
}

export function construirCsvExcelChile(
  encabezados: string[],
  filas: Array<Array<string | number | null | undefined>>
): string {
  const lineas = [
    encabezados.map(escaparCeldaCsv).join(';'),
    ...filas.map((fila) => fila.map(escaparCeldaCsv).join(';')),
  ];
  return '\uFEFF' + lineas.join('\r\n');
}

function descargarArchivoCsv(nombreArchivo: string, contenidoUtf8Bom: string): void {
  const blob = new Blob([contenidoUtf8Bom], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nombreArchivo;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function fechaHoyIso(): string {
  return new Date().toISOString().slice(0, 10);
}

// -----------------------------------------------------------------------------
// 1. EXPORTADOR MATRIZ PME (COMPATIBLE CON PLATAFORMA PME MINEDUC)
// -----------------------------------------------------------------------------

export function exportarMatrizPmeCsv(contexto: ContextoEvaluacionInstitucional): string {
  const headers = [
    'RBD',
    'Establecimiento',
    'Anio',
    'Mes_Corte',
    'Codigo_Accion',
    'Dimension_PME',
    'EID_Estandar',
    'Nombre_Accion',
    'Fuente_Financiamiento',
    'Cargo_Responsable',
    'Presupuesto_Asignado_CLP',
    'Monto_Ejecutado_CLP',
    'Ejecucion_Financiera_Pct',
    'Nivel_MINEDUC_Declarado',
    'Avance_Bruto_Pct',
    'Nivel_Evidencia',
    'Factor_Ponderacion',
    'Concrecion_Real_Pct',
    'Verificador_Evidencia',
  ];

  const filas = contexto.acciones_pme.map((a) => {
    const ejecFinPct =
      a.presupuesto_planificado_clp > 0
        ? Math.round((a.presupuesto_ejecutado_clp / a.presupuesto_planificado_clp) * 100)
        : 0;
    const nivelMineduc = calcularNivelImplementacionMineduc(a.avance_pedagogico_pct);
    const factor = FACTOR_CALIDAD_EVIDENCIA[a.evidencia_nivel_maximo];
    const concrecionReal = calcularConcrecionRealAccion(a);

    return [
      `${contexto.perfil.rbd}-${contexto.perfil.dv_rbd}`,
      contexto.perfil.nombre,
      contexto.anio_escolar,
      contexto.mes_escolar,
      a.codigo_accion,
      ETIQUETAS_DIMENSION_PME[a.dimension],
      a.codigo_eid,
      a.nombre,
      a.fuente_financiamiento,
      a.cargo_responsable,
      a.presupuesto_planificado_clp,
      a.presupuesto_ejecutado_clp,
      ejecFinPct,
      nivelMineduc,
      a.avance_pedagogico_pct,
      `N${a.evidencia_nivel_maximo}`,
      factor.toFixed(2),
      concrecionReal,
      a.evidencias_resumen,
    ];
  });

  const filename = `matriz_pme_mineduc_rbd${contexto.perfil.rbd}_${fechaHoyIso()}.csv`;
  descargarArchivoCsv(filename, construirCsvExcelChile(headers, filas));
  return filename;
}

// -----------------------------------------------------------------------------
// 2. EXPORTADOR PLAN DE MITIGACIÓN DE HALLAZGOS DE AUDITORÍA IA
// -----------------------------------------------------------------------------

export interface HallazgoExportable {
  codigo_hallazgo: string;
  severidad: string;
  norma_relacionada: string;
  estado_resolucion: string;
  utm_max_estimada: number;
  cargo_responsable: string;
  descripcion: string;
  clausula_remedial_consejo_escolar: string;
}

export function exportarPlanMitigacionCsv(
  perfil: PerfilEstablecimiento,
  hallazgos: HallazgoExportable[],
  fechaAuditoria = fechaHoyIso()
): string {
  const headers = [
    'RBD',
    'Establecimiento',
    'Fecha_Auditoria',
    'ID_Hallazgo',
    'Severidad',
    'Norma_Referencia',
    'Estado',
    'Exposicion_Min_UTM',
    'Exposicion_Max_UTM',
    'Responsable',
    'Hallazgo',
    'Clausula_Remedial_Sugerida',
  ];

  const filas = hallazgos.map((h) => {
    const utmMin =
      h.utm_max_estimada >= 501
        ? 501
        : h.utm_max_estimada >= 51
          ? 51
          : h.utm_max_estimada > 0
            ? 1
            : 0;

    return [
      `${perfil.rbd}-${perfil.dv_rbd}`,
      perfil.nombre,
      fechaAuditoria,
      h.codigo_hallazgo,
      h.severidad,
      h.norma_relacionada,
      h.estado_resolucion,
      utmMin,
      h.utm_max_estimada,
      h.cargo_responsable,
      h.descripcion,
      h.clausula_remedial_consejo_escolar,
    ];
  });

  const filename = `plan_mitigacion_sie_rbd${perfil.rbd}_${fechaHoyIso()}.csv`;
  descargarArchivoCsv(filename, construirCsvExcelChile(headers, filas));
  return filename;
}

// -----------------------------------------------------------------------------
// 3. EXPORTADOR RANKING DE RED SOSTENEDOR / SLEP
// -----------------------------------------------------------------------------

export function exportarRankingRedCsv(resumen: ResumenSostenedor): string {
  const headers = [
    'Mes_Escolar',
    'RBD',
    'Establecimiento',
    'Comuna',
    'Dependencia',
    'Matricula',
    'Origen_Datos',
    'Nivel_Riesgo',
    'Concrecion_Real_Pct',
    'Avance_Declarado_Pct',
    'Brecha_Pts',
    'Cumplimiento_SIE_Pct',
    'Ejecucion_Financiera_Pct',
    'Alertas_Criticas',
    'Exposicion_SIE_UTM',
    'Exposicion_SIE_CLP',
  ];

  const filas = resumen.establecimientos.map((e) => [
    resumen.mes_escolar,
    e.rbd,
    e.nombre,
    e.comuna,
    e.dependencia,
    e.matricula,
    e.origen.toUpperCase(),
    e.nivel_riesgo,
    e.concrecion_real,
    e.avance_declarado,
    e.concrecion_real - e.avance_declarado,
    e.cumplimiento_normativo,
    e.ejecucion_financiera,
    e.alertas_criticas,
    e.exposicion_utm,
    e.exposicion_clp,
  ]);

  const filename = `ranking_red_sostenedor_mes${resumen.mes_escolar}_${fechaHoyIso()}.csv`;
  descargarArchivoCsv(filename, construirCsvExcelChile(headers, filas));
  return filename;
}
