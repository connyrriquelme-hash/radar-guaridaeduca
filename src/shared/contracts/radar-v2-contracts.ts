import { z } from 'zod';

// =============================================================================
// 1. VALIDADOR REAL DE RUT CHILENO (MÓDULO 11)
// =============================================================================

export function limpiarRut(rut: string): string {
  return rut.replace(/[^0-9kK]/g, '').toUpperCase();
}

export function formatearRut(rut: string): string {
  const limpio = limpiarRut(rut);
  if (limpio.length < 2) return rut;
  const cuerpo = limpio.slice(0, -1);
  const dv = limpio.slice(-1);
  const cuerpoFormateado = cuerpo.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${cuerpoFormateado}-${dv}`;
}

export function validarRutChileno(rut: string): boolean {
  const limpio = limpiarRut(rut);
  if (limpio.length < 7 || limpio.length > 9) return false;

  const cuerpo = limpio.slice(0, -1);
  const dvIngresado = limpio.slice(-1);

  if (!/^\d+$/.test(cuerpo)) return false;

  let suma = 0;
  let multiplicador = 2;

  for (let i = cuerpo.length - 1; i >= 0; i--) {
    suma += Number(cuerpo[i]) * multiplicador;
    multiplicador = multiplicador === 7 ? 2 : multiplicador + 1;
  }

  const resto = 11 - (suma % 11);
  const dvEsperado = resto === 11 ? '0' : resto === 10 ? 'K' : String(resto);

  return dvIngresado === dvEsperado;
}

export const RutChilenoSchema = z
  .string()
  .min(8, 'RUT demasiado corto')
  .max(12, 'RUT demasiado largo')
  .refine(validarRutChileno, {
    message: 'RUT chileno inválido según dígito verificador Módulo 11',
  });

// =============================================================================
// 2. ENUMS Y CATÁLOGOS BASE
// =============================================================================

export const DependenciaSchema = z.enum([
  'MUNICIPAL_SLEP',
  'PARTICULAR_SUBVENCIONADO',
  'PARTICULAR_PAGADO',
  'ADM_DELEGADA',
]);
export type Dependencia = z.infer<typeof DependenciaSchema>;

export const CargoResponsableSchema = z.enum([
  'DIRECCION',
  'UTP',
  'INSPECTORIA',
  'CONVIVENCIA',
  'PIE',
  'FINANZAS',
]);
export type CargoResponsable = z.infer<typeof CargoResponsableSchema>;

export const DimensionPmeSchema = z.enum([
  'GESTION_PEDAGOGICA',
  'LIDERAZGO',
  'CONVIVENCIA_ESCOLAR',
  'GESTION_RECURSOS',
]);
export type DimensionPme = z.infer<typeof DimensionPmeSchema>;

export const FuenteFinanciamientoSchema = z.enum([
  'SEP',
  'PIE',
  'SUBVENCION_GENERAL',
  'PRO_RETENCION',
  'MANTENIMIENTO',
  'RECURSOS_PROPIOS',
]);
export type FuenteFinanciamiento = z.infer<typeof FuenteFinanciamientoSchema>;

export const SeveridadSieSchema = z.enum(['LEVE', 'MENOS_GRAVE', 'GRAVE']);
export type SeveridadSie = z.infer<typeof SeveridadSieSchema>;

export const CategoriaDesempenoSchema = z.enum([
  'ALTO',
  'MEDIO',
  'MEDIO_BAJO',
  'INSUFICIENTE',
  'SIN_CATEGORIA',
]);
export type CategoriaDesempeno = z.infer<typeof CategoriaDesempenoSchema>;

export const NivelImplementacionMineducSchema = z.enum([
  'NO_IMPLEMENTADA',
  'IMPLEMENTACION_INICIAL',
  'IMPLEMENTACION_INTERMEDIA',
  'IMPLEMENTACION_AVANZADA',
  'IMPLEMENTACION_COMPLETA',
]);
export type NivelImplementacionMineduc = z.infer<typeof NivelImplementacionMineducSchema>;

export const AmbitoNormativoSchema = z.enum([
  'GOBERNANZA',
  'CONVIVENCIA',
  'CURRICULAR_EVALUACION',
  'INCLUSION_PIE',
  'FINANZAS_SIE',
  'INFRAESTRUCTURA_SEGURIDAD',
  'LABORAL_DATOS',
]);
export type AmbitoNormativo = z.infer<typeof AmbitoNormativoSchema>;

export const EstadoCumplimientoNormaSchema = z.enum([
  'CUMPLE',
  'EN_PROCESO',
  'INCUMPLIMIENTO',
  'NO_APLICA',
  'PENDIENTE',
]);
export type EstadoCumplimientoNorma = z.infer<typeof EstadoCumplimientoNormaSchema>;

// =============================================================================
// 3. PERFIL DEL ESTABLECIMIENTO (UNIÓN DISCRIMINADA POR DEPENDENCIA)
// Impide combinaciones normativamente imposibles en Chile
// =============================================================================

const PerfilBaseFields = {
  id: z.string().min(1),
  rbd: z.number().int().positive(),
  dv_rbd: z.string().length(1),
  nombre: z.string().min(3),
  rut_sostenedor: RutChilenoSchema,
  nombre_sostenedor: z.string().min(3),
  comuna: z.string().min(2),
  region: z.string().min(2),
  imparte_parvularia: z.boolean(),
  imparte_basica: z.boolean(),
  imparte_media: z.boolean(),
  tiene_jec: z.boolean(),
  matricula_actual: z.number().int().nonnegative(),
  ive_sinae_pct: z.number().min(0).max(100).nullable(),
  categoria_desempeno_agencia: CategoriaDesempenoSchema,
};

export const PerfilEstablecimientoSchema = z.discriminatedUnion('dependencia', [
  z.object({
    ...PerfilBaseFields,
    dependencia: z.literal('MUNICIPAL_SLEP'),
    tiene_convenio_sep: z.boolean(),
    tiene_pie: z.boolean(),
    adscrito_sae: z.literal(true),
    sujeto_compras_publicas: z.literal(true),
    tiene_cobro_financiamiento_compartido: z.literal(false),
  }),
  z.object({
    ...PerfilBaseFields,
    dependencia: z.literal('PARTICULAR_SUBVENCIONADO'),
    tiene_convenio_sep: z.boolean(),
    tiene_pie: z.boolean(),
    adscrito_sae: z.literal(true),
    sujeto_compras_publicas: z.literal(false),
    tiene_cobro_financiamiento_compartido: z.boolean(),
  }),
  z.object({
    ...PerfilBaseFields,
    dependencia: z.literal('PARTICULAR_PAGADO'),
    // Regla legal Chile: un Particular Pagado NO puede tener SEP, PIE subvencionado, SAE ni Compras Públicas
    tiene_convenio_sep: z.literal(false),
    tiene_pie: z.literal(false),
    adscrito_sae: z.literal(false),
    sujeto_compras_publicas: z.literal(false),
    tiene_cobro_financiamiento_compartido: z.literal(false),
  }),
  z.object({
    ...PerfilBaseFields,
    dependencia: z.literal('ADM_DELEGADA'),
    tiene_convenio_sep: z.boolean(),
    tiene_pie: z.boolean(),
    adscrito_sae: z.literal(true),
    sujeto_compras_publicas: z.literal(false),
    tiene_cobro_financiamiento_compartido: z.literal(false),
  }),
]);
export type PerfilEstablecimiento = z.infer<typeof PerfilEstablecimientoSchema>;

// =============================================================================
// 4. ESQUEMAS OPERATIVOS (CATÁLOGO, PME, PROTOCOLOS, PIE, ALERTAS)
// =============================================================================

export const ObligacionNormativaSchema = z.object({
  codigo: z.string().min(3),
  titulo: z.string().min(3),
  cuerpo_legal: z.string().min(3),
  ambito: AmbitoNormativoSchema,
  cargo_responsable: CargoResponsableSchema,
  severidad_sie: SeveridadSieSchema,
  utm_min: z.number().int().nonnegative(),
  utm_max: z.number().int().nonnegative(),
  criterio_fiscalizacion_sie: z.string().min(5),
  periodicidad: z.enum(['PERMANENTE', 'MENSUAL', 'TRIMESTRAL', 'ANUAL', 'CUATRIENAL', 'HITO_UNICO']),
  fecha_plazo_adecuacion: z.string().nullable(),
  aplica_municipal_slep: z.boolean(),
  aplica_particular_subv: z.boolean(),
  aplica_particular_pagado: z.boolean(),
  aplica_adm_delegada: z.boolean(),
  requiere_parvularia: z.boolean(),
  requiere_basica_o_media: z.boolean(),
  requiere_sep: z.boolean(),
  requiere_pie: z.boolean(),
  requiere_compras_publicas: z.boolean(),
  requiere_financiamiento_compartido: z.boolean(),
});
export type ObligacionNormativa = z.infer<typeof ObligacionNormativaSchema>;

export const CumplimientoNormaSnapshotSchema = z.object({
  codigo_norma: z.string(),
  estado: EstadoCumplimientoNormaSchema,
  porcentaje_avance: z.number().int().min(0).max(100),
  observacion: z.string().optional(),
});
export type CumplimientoNormaSnapshot = z.infer<typeof CumplimientoNormaSnapshotSchema>;

export const AccionPmeSnapshotSchema = z.object({
  id: z.string(),
  codigo_accion: z.string(),
  nombre: z.string(),
  dimension: DimensionPmeSchema,
  subdimension: z.string(),
  codigo_eid: z.string(),
  fuente_financiamiento: FuenteFinanciamientoSchema,
  cargo_responsable: CargoResponsableSchema,
  presupuesto_planificado_clp: z.number().int().nonnegative(),
  presupuesto_ejecutado_clp: z.number().int().nonnegative(),
  avance_pedagogico_pct: z.number().int().min(0).max(100),
  /** 0 = Sin evidencia, 1 = Trámite/Papel, 2 = Implementación, 3 = Impacto */
  evidencia_nivel_maximo: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  evidencias_resumen: z.string(),
});
export type AccionPmeSnapshot = z.infer<typeof AccionPmeSnapshotSchema>;

export const ProtocoloRelojSchema = z.object({
  id: z.string(),
  /** Código anonimizado Ley 21.719 (ej. CONV-2026-014) — prohibido nombre o RUT */
  codigo_caso_anonimo: z
    .string()
    .regex(/^[A-Z]{3,5}-\d{4}-\d{3,4}$/, 'Debe usar formato anonimizado ej. CONV-2026-014'),
  tipo_protocolo: z.enum([
    'MALTRATO_ACOSO_ESCOLAR',
    'VIOLENCIA_ADULTO_ESTUDIANTE',
    'VULNERACION_DERECHOS',
    'AGRESION_SEXUAL',
    'DESREGULACION_EMOCIONAL_DEC',
    'DROGAS_ALCOHOL',
    'ACCIDENTE_ESCOLAR',
    'AULA_SEGURA_EXPULSION',
  ]),
  fecha_activacion: z.string(),
  estado: z.enum(['ABIERTO', 'EN_INVESTIGACION', 'RESUELTO', 'DERIVADO_TRIBUNAL_OLN', 'CERRADO']),
  medida_proteccion_dia_1: z.boolean(),
  tiene_suspension_cautelar: z.boolean(),
  dias_habiles_suspension: z.number().int().nonnegative(),
  monitoreo_pedagogico_suspension: z.boolean(),
  dias_transcurridos_investigacion: z.number().int().nonnegative(),
  es_expulsion_o_cancelacion: z.boolean(),
  notificado_sie_seremi_5_dias: z.boolean(),
  resumen_anonimo: z.string(),
});
export type ProtocoloReloj = z.infer<typeof ProtocoloRelojSchema>;

export const CursoPieSnapshotSchema = z.object({
  id: z.string(),
  curso_codigo: z.string(),
  nivel_educativo: z.enum(['PARVULARIA', 'BASICA', 'MEDIA']),
  cantidad_neep: z.number().int().nonnegative(),
  cantidad_neet: z.number().int().nonnegative(),
  resolucion_excepcional_secreduc: z.boolean(),
  fudei_al_dia: z.number().int().nonnegative(),
  fudei_vencidos: z.number().int().nonnegative(),
  horas_apoyo_aula_semanales: z.number().int().nonnegative(),
});
export type CursoPieSnapshot = z.infer<typeof CursoPieSnapshotSchema>;

export const AlertaRiesgoInstitucionalSchema = z.object({
  id: z.string(),
  codigo_regla: z.string(),
  titulo: z.string(),
  descripcion: z.string(),
  severidad: z.enum(['CRITICA', 'ALTA', 'MEDIA']),
  cargo_responsable: CargoResponsableSchema,
  norma_codigo: z.string().nullable(),
  utm_min: z.number().int().nonnegative(),
  utm_max: z.number().int().nonnegative(),
  clp_max_estimado: z.number().int().nonnegative(),
  accion_sugerida: z.string(),
});
export type AlertaRiesgoInstitucional = z.infer<typeof AlertaRiesgoInstitucionalSchema>;

export const ContextoEvaluacionInstitucionalSchema = z.object({
  perfil: PerfilEstablecimientoSchema,
  anio_escolar: z.number().int().min(2024).max(2035),
  /** Mes simulado del año escolar (3 = Marzo ... 12 = Diciembre) */
  mes_escolar: z.number().int().min(3).max(12),
  utm_referencia_clp: z.number().int().positive().default(69889),
  coordinador_convivencia_exclusivo: z.boolean(),
  sesiones_consejo_escolar_realizadas: z.number().int().nonnegative(),
  movimientos_sie_sin_accion_pme_count: z.number().int().nonnegative(),
  movimientos_sie_sin_accion_pme_clp: z.number().int().nonnegative(),
  cumplimiento_normas: z.array(CumplimientoNormaSnapshotSchema),
  acciones_pme: z.array(AccionPmeSnapshotSchema),
  protocolos_activos: z.array(ProtocoloRelojSchema),
  cursos_pie: z.array(CursoPieSnapshotSchema),
});
export type ContextoEvaluacionInstitucional = z.infer<typeof ContextoEvaluacionInstitucionalSchema>;

export const ResumenDimensionPmeSchema = z.object({
  dimension: DimensionPmeSchema,
  etiqueta: z.string(),
  cantidad_acciones: z.number().int().nonnegative(),
  presupuesto_planificado_clp: z.number().int().nonnegative(),
  presupuesto_ejecutado_clp: z.number().int().nonnegative(),
  ejecucion_financiera_pct: z.number().min(0).max(200),
  avance_fisico_pct: z.number().min(0).max(100),
  concrecion_real_pct: z.number().min(0).max(100),
});
export type ResumenDimensionPme = z.infer<typeof ResumenDimensionPmeSchema>;

export const ResultadoEvaluacionInstitucionalSchema = z.object({
  establecimiento_id: z.string(),
  rbd: z.number().int(),
  mes_escolar: z.number().int(),
  utm_referencia_clp: z.number().int(),
  indice_concrecion_real_pct: z.number().min(0).max(100),
  avance_pedagogico_bruto_pct: z.number().min(0).max(100),
  ejecucion_financiera_global_pct: z.number().min(0).max(200),
  cumplimiento_normativo_pct: z.number().min(0).max(100),
  obligaciones_aplicables_count: z.number().int().nonnegative(),
  obligaciones_cumplidas_count: z.number().int().nonnegative(),
  exposicion_sie_utm_min: z.number().int().nonnegative(),
  exposicion_sie_utm_max: z.number().int().nonnegative(),
  exposicion_sie_clp_min: z.number().int().nonnegative(),
  exposicion_sie_clp_max: z.number().int().nonnegative(),
  dimensiones_pme: z.array(ResumenDimensionPmeSchema),
  alertas: z.array(AlertaRiesgoInstitucionalSchema),
  semaforo_global: z.enum(['VERDE', 'AMBAR', 'ROJO']),
});
export type ResultadoEvaluacionInstitucional = z.infer<typeof ResultadoEvaluacionInstitucionalSchema>;

// =============================================================================
// 5. CONTRATO LIMPIO PARA GEMINI STRUCTURED OUTPUTS (FASE 2)
// Sin .superRefine ni .refine para conversión directa a JSON Schema estricto
// =============================================================================

export const EstadoResolucionHallazgoSchema = z.enum([
  'ABIERTO',
  'EN_CONSEJO_ESCOLAR',
  'RESUELTO',
  'DESCARTADO',
]);
export type EstadoResolucionHallazgo = z.infer<typeof EstadoResolucionHallazgoSchema>;

export const TipoDocumentoAuditoriaSchema = z.enum([
  'PEI',
  'RICE',
  'REGLAMENTO_EVALUACION_D67',
  'PME_PDF',
  'PGCE',
]);
export type TipoDocumentoAuditoria = z.infer<typeof TipoDocumentoAuditoriaSchema>;

export const AuditoriaCoherenciaGeminiSchema = z.object({
  establecimiento_rbd: z.number().int(),
  anio_escolar: z.number().int(),
  puntaje_coherencia_global: z.number().int(),
  puntaje_cumplimiento_normativo: z.number().int(),
  puntaje_coherencia_inclusiva: z.number().int(),
  resumen_ejecutivo: z.string(),
  matriz_alineacion: z.object({
    pei_vs_pme_pct: z.number().int(),
    rice_vs_ley_21809_pct: z.number().int(),
    rice_vs_ley_21801_modo_aula_pct: z.number().int(),
    d67_vs_practica_evaluativa_pct: z.number().int(),
  }),
  normas_derogadas_detectadas: z.array(
    z.object({
      norma_citada: z.string(),
      documento_origen: TipoDocumentoAuditoriaSchema,
      referencia_pagina: z.string(),
      norma_vigente_reemplazo: z.string(),
    })
  ),
  verificadores_pme_a_elevar: z.array(
    z.object({
      accion_o_referencia: z.string(),
      verificador_actual_papel: z.string(),
      nivel_actual: z.enum(['NIVEL_0', 'NIVEL_1']),
      propuesta_verificador_n2_n3: z.string(),
      referencia_pagina: z.string(),
    })
  ),
  hallazgos: z.array(
    z.object({
      codigo_hallazgo: z.string(),
      tipo_hallazgo: z.enum([
        'CONTRADICCION_NORMATIVA',
        'VACIO_PROTOCOLO',
        'DESALINEACION_PEI_PME',
        'RIESGO_RENDICION_SIE',
        'OBSOLESCENCIA_LEGAL',
      ]),
      severidad: z.enum(['CRITICA', 'ALTA', 'MEDIA', 'BAJA']),
      documento_origen: TipoDocumentoAuditoriaSchema,
      referencia_pagina: z.string(),
      articulo_referencia: z.string(),
      norma_relacionada: z.string(),
      descripcion: z.string(),
      cita_textual_relevante: z.string(),
      recomendacion_accionable: z.string(),
      clausula_remedial_consejo_escolar: z.string(),
      cargo_responsable: z.enum(['DIRECCION', 'UTP', 'INSPECTORIA', 'CONVIVENCIA', 'PIE', 'FINANZAS']),
      utm_max_estimada: z.number().int(),
    })
  ),
});
export type AuditoriaCoherenciaGemini = z.infer<typeof AuditoriaCoherenciaGeminiSchema>;

// =============================================================================
// 6. CONTRATOS DE ENTRADA FASE 2 (AUDITORÍA PDF Y CRUD D1)
// =============================================================================

export const DocumentoSeccionInputSchema = z.object({
  codigo_seccion: z.string().min(1),
  titulo_seccion: z.string().min(1),
  pagina_inicio: z.number().int().min(1),
  pagina_fin: z.number().int().min(1),
  contenido_texto: z.string(),
  sha256_seccion: z.string().min(8),
});
export type DocumentoSeccionInput = z.infer<typeof DocumentoSeccionInputSchema>;

export const DocumentoExtraidoInputSchema = z.object({
  tipo_documento: TipoDocumentoAuditoriaSchema,
  nombre_archivo: z.string().min(1),
  total_paginas: z.number().int().min(1),
  sha256_archivo: z.string().min(8),
  texto_extraido: z.string().min(30, 'El documento debe contener texto suficiente para auditar'),
  pii_anonimizado_count: z.number().int().nonnegative().default(0),
  secciones: z.array(DocumentoSeccionInputSchema).optional(),
});
export type DocumentoExtraidoInput = z.infer<typeof DocumentoExtraidoInputSchema>;

export const EjecutarAuditoriaRequestSchema = z.object({
  perfil: PerfilEstablecimientoSchema,
  anio_escolar: z.number().int().min(2024).max(2035).default(2026),
  utm_referencia_clp: z.number().int().positive().default(69889),
  documentos: z
    .array(DocumentoExtraidoInputSchema)
    .min(1, 'Debe adjuntar al menos 1 documento')
    .max(4, 'Máximo 4 documentos simultáneos por auditoría'),
});
export type EjecutarAuditoriaRequest = z.infer<typeof EjecutarAuditoriaRequestSchema>;

export const CrearAccionPmeSchema = z.object({
  establecimiento_id: z.string().min(1),
  anio_escolar: z.number().int().min(2024).max(2035).default(2026),
  codigo_accion: z.string().min(3).max(30),
  nombre: z.string().min(5).max(200),
  dimension: DimensionPmeSchema,
  subdimension: z.string().min(3).max(120),
  codigo_eid: z.string().min(3).max(40).default('EID-GP-4.1'),
  fuente_financiamiento: FuenteFinanciamientoSchema,
  cargo_responsable: CargoResponsableSchema,
  presupuesto_planificado_clp: z.number().int().nonnegative(),
  presupuesto_ejecutado_clp: z.number().int().nonnegative().default(0),
  avance_pedagogico_pct: z.number().int().min(0).max(100).default(0),
  evidencia_nivel_maximo: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]).default(1),
  evidencias_resumen: z.string().default('Verificador inicial pendiente de validación UTP'),
});
export type CrearAccionPmeInput = z.infer<typeof CrearAccionPmeSchema>;

export const ActualizarAvanceAccionSchema = z.object({
  periodo: z.enum(['TRIMESTRE_1', 'SEMESTRE_1', 'TRIMESTRE_3', 'CIERRE_ANUAL']).default('TRIMESTRE_3'),
  porcentaje_implementacion_actual: z.number().int().min(0).max(100),
  monto_ejecutado_acumulado_clp: z.number().int().nonnegative(),
  justificacion_desviacion: z.string().optional(),
});
export type ActualizarAvanceAccionInput = z.infer<typeof ActualizarAvanceAccionSchema>;

export const CrearProtocoloSchema = z.object({
  establecimiento_id: z.string().min(1),
  anio_escolar: z.number().int().min(2024).max(2035).default(2026),
  codigo_caso_anonimo: z
    .string()
    .regex(/^[A-Z]{3,5}-\d{4}-\d{3,4}$/, 'Formato anonimizado obligatorio: ej. CONV-2026-014 (sin nombres ni RUT)'),
  tipo_protocolo: ProtocoloRelojSchema.shape.tipo_protocolo,
  fecha_activacion: z.string().min(10),
  medida_proteccion_dia_1: z.boolean(),
  tiene_suspension_cautelar: z.boolean().default(false),
  dias_habiles_suspension: z.number().int().nonnegative().default(0),
  monitoreo_pedagogico_suspension: z.boolean().default(true),
  es_expulsion_o_cancelacion: z.boolean().default(false),
  notificado_sie_seremi_5_dias: z.boolean().default(false),
  resumen_anonimo: z.string().min(10).max(500),
});
export type CrearProtocoloInput = z.infer<typeof CrearProtocoloSchema>;

// =============================================================================
// 7. CONTRATOS FASE 3: IMPORTADORES CSV, EVIDENCIAS Y CIERRE ANUAL PME + IA
// =============================================================================

export const CsvAccionPmeRowSchema = z.object({
  codigo_accion: z.string().min(2).max(40),
  dimension: DimensionPmeSchema,
  objetivo_estrategico: z.string().min(3).max(240),
  nombre: z.string().min(4).max(240),
  cargo_responsable: CargoResponsableSchema,
  fuente_financiamiento: z.enum([
    'SEP',
    'PIE',
    'SUBVENCION_GENERAL',
    'MANTENIMIENTO',
    'PRO_RETENCION',
    'PRIVADO',
    'RECURSOS_PROPIOS',
    'SIN_COSTO',
  ]),
  tipo_gasto: z.enum(['RRHH', 'OPERACION', 'INFRAESTRUCTURA', 'ATE', 'EQUIPAMIENTO', 'OTRO']).default('OPERACION'),
  presupuesto_asignado_clp: z.number().int().nonnegative(),
  avance_pct: z.number().int().min(0).max(100),
});
export type CsvAccionPmeRow = z.infer<typeof CsvAccionPmeRowSchema>;

export const CsvMovimientoFinancieroRowSchema = z.object({
  fecha_gasto: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha debe tener formato YYYY-MM-DD'),
  codigo_accion_pme: z.string().optional().default(''),
  fuente_financiamiento: z.enum([
    'SEP',
    'PIE',
    'SUBVENCION_GENERAL',
    'MANTENIMIENTO',
    'PRO_RETENCION',
    'RECURSOS_PROPIOS',
  ]),
  tipo_gasto: z.enum(['RRHH', 'OPERACION', 'INFRAESTRUCTURA', 'ATE', 'EQUIPAMIENTO', 'OTRO']).default('OPERACION'),
  rut_proveedor: z.string().min(7).max(15),
  modalidad_compra: z.string().min(2).max(60).default('COMPRA_DIRECTA'),
  numero_documento: z.string().min(1).max(60),
  concepto: z.string().min(3).max(240),
  monto_clp: z.number().int().positive(),
  estado_rendicion_sie: z.enum(['PENDIENTE', 'RENDIDO', 'OBSERVADO_SIE', 'RECHAZADO_SIE']).default('PENDIENTE'),
});
export type CsvMovimientoFinancieroRow = z.infer<typeof CsvMovimientoFinancieroRowSchema>;

export const CsvEficienciaInternaRowSchema = z.object({
  periodo: z.enum(['MARZO', 'SEMESTRE_1', 'CIERRE_ANUAL']),
  nivel_educativo: z.string().min(2).max(40),
  matricula_inicial: z.number().int().nonnegative(),
  matricula_final: z.number().int().nonnegative(),
  retiros: z.number().int().nonnegative(),
  asistencia_promedio_pct: z.number().min(0).max(100),
  inasistencia_grave_pct: z.number().min(0).max(100),
  aprobacion_pct: z.number().min(0).max(100),
  repitencia_pct: z.number().min(0).max(100),
});
export type CsvEficienciaInternaRow = z.infer<typeof CsvEficienciaInternaRowSchema>;

export const CsvResultadoAprendizajeRowSchema = z.object({
  instrumento: z.enum([
    'DIA_INICIO',
    'DIA_INTERMEDIO',
    'DIA_CIERRE',
    'SIMCE',
    'PAES',
    'COBERTURA_CURRICULAR',
  ]),
  nivel_curso: z.string().min(2).max(40),
  asignatura: z.string().min(2).max(80),
  logro_pct: z.number().min(0).max(400),
  pct_adecuado: z.number().min(0).max(100).default(0),
  pct_elemental: z.number().min(0).max(100).default(0),
  pct_insuficiente: z.number().min(0).max(100).default(0),
});
export type CsvResultadoAprendizajeRow = z.infer<typeof CsvResultadoAprendizajeRowSchema>;

export const CrearEvidenciaSchema = z.object({
  establecimiento_id: z.string().min(1),
  accion_id: z.string().min(1),
  norma_codigo: z.string().nullable().optional(),
  titulo: z.string().min(4).max(180),
  tipo_verificador: z.string().min(3).max(80),
  nivel_calidad: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  url_o_referencia: z.string().max(300).optional().default(''),
  sha256_evidencia: z.string().max(128).optional().default(''),
});
export type CrearEvidenciaInput = z.infer<typeof CrearEvidenciaSchema>;

// Esquema limpio para Gemini Structured Outputs (Cierre Anual PME + Cuenta Pública)
export const SintesisCierreAnualGeminiSchema = z.object({
  establecimiento_rbd: z.number().int(),
  anio_escolar: z.number().int(),
  balance_dimensiones: z.array(
    z.object({
      dimension: DimensionPmeSchema,
      nivel_concrecion_evaluado: z.enum(['CRITICO', 'INICIAL', 'EN_DESARROLLO', 'CONSOLIDADO']),
      logros_sustentados_n2_n3: z.string(),
      nudos_criticos_reales: z.string(),
    })
  ),
  borrador_evaluacion_anual_mineduc: z.array(
    z.object({
      codigo_accion: z.string(),
      nombre_accion: z.string(),
      decision_continuidad: z.enum(['MANTENER', 'REFORMULAR', 'POSTERGAR', 'ELIMINAR', 'CONCLUIDA']),
      justificacion_tecnica_mineduc: z.string(),
    })
  ),
  borrador_cuenta_publica: z.object({
    gestion_pedagogica_y_resultados: z.string(),
    convivencia_y_clima: z.string(),
    gestion_recursos_y_subvenciones: z.string(),
    desafios_anio_siguiente: z.string(),
  }),
  prioridades_estrategicas_proximo_anio: z.array(
    z.object({
      prioridad_num: z.number().int(),
      foco_estrategico: z.string(),
      brecha_dia_o_sie_origen: z.string(),
      cargo_responsable: z.enum(['DIRECCION', 'UTP', 'INSPECTORIA', 'CONVIVENCIA', 'PIE', 'FINANZAS']),
      meta_sugerida: z.string(),
    })
  ),
});
export type SintesisCierreAnualGemini = z.infer<typeof SintesisCierreAnualGeminiSchema>;

export interface ResumenCierreAnual {
  establecimiento_id: string;
  rbd: number;
  anio_escolar: number;
  origen: 'd1' | 'demo_sintetico';
  balance_fuentes: Array<{
    fuente: string;
    asignado_clp: number;
    ejecutado_clp: number;
    saldo_clp: number;
    ejecucion_pct: number;
    rrhh_clp: number;
    rrhh_pct: number;
  }>;
  gastos_sin_accion_pme: Array<{
    id: string;
    fecha_egreso: string;
    fuente: string;
    monto_clp: number;
    numero_documento: string;
    glosa: string;
  }>;
  proveedores_ate_pendientes_l20845: Array<{
    rut_proveedor: string;
    razon_social: string;
    registro_ate_vigente: boolean;
    declaracion_l20845: boolean;
  }>;
  matriz_concrecion_dimensiones: Array<{
    dimension: DimensionPme;
    etiqueta: string;
    total_acciones: number;
    no_implementada: number;
    inicial: number;
    parcial: number;
    adecuada: number;
    optima: number;
    evidencias_n1_o_cero: number;
    evidencias_n2_n3: number;
    concrecion_real_pct: number;
  }>;
  trayectoria_dia: Array<{
    asignatura: string;
    nivel: string;
    dia_inicio_pct: number | null;
    dia_intermedio_pct: number | null;
    dia_cierre_pct: number | null;
    variacion_pts: number | null;
  }>;
  eficiencia_interna: Array<{
    periodo: string;
    nivel_educativo: string;
    matricula_inicial: number;
    matricula_final: number;
    retiros: number;
    asistencia_promedio_pct: number;
    inasistencia_grave_pct: number;
    aprobacion_pct: number;
    repitencia_pct: number;
  }>;
}

// =============================================================================
// 8. CONTRATO FASE 4 B2G: CONSOLA CONSOLIDADA DE SOSTENEDOR / SLEP
// =============================================================================

export const NivelRiesgoRedSchema = z.enum(['CRITICO', 'ALTO', 'MODERADO', 'BAJO']);
export type NivelRiesgoRed = z.infer<typeof NivelRiesgoRedSchema>;

export const EstablecimientoRedSnapshotSchema = z.object({
  id: z.string(),
  rbd: z.number().int(),
  nombre: z.string(),
  comuna: z.string(),
  dependencia: DependenciaSchema,
  matricula: z.number().int().nonnegative(),
  origen: z.enum(['d1', 'demo']),
  perfil_demo_id: z.string().optional(),
  nivel_riesgo: NivelRiesgoRedSchema,
  concrecion_real: z.number().min(0).max(100),
  avance_declarado: z.number().min(0).max(100),
  cumplimiento_normativo: z.number().min(0).max(100),
  ejecucion_financiera: z.number().min(0).max(200),
  exposicion_utm: z.number().int().nonnegative(),
  exposicion_clp: z.number().int().nonnegative(),
  alertas_criticas: z.number().int().nonnegative(),
  alertas_totales: z.number().int().nonnegative(),
  ultima_auditoria_ia: z
    .object({
      fecha: z.string(),
      coherencia_global: z.number().int().min(0).max(100),
      exposicion_utm: z.number().int().nonnegative(),
    })
    .nullable()
    .optional(),
});
export type EstablecimientoRedSnapshot = z.infer<typeof EstablecimientoRedSnapshotSchema>;

export const BrechaSistemicaRedSchema = z.object({
  codigo_norma: z.string(),
  titulo: z.string(),
  cantidad_establecimientos: z.number().int().positive(),
  severidad: SeveridadSieSchema,
  exposicion_utm_acumulada: z.number().int().nonnegative(),
});
export type BrechaSistemicaRed = z.infer<typeof BrechaSistemicaRedSchema>;

export const ResumenSostenedorSchema = z.object({
  mes_escolar: z.number().int().min(3).max(12),
  modo_datos: z.enum(['d1', 'mixto', 'demo']),
  resumen_red: z.object({
    total_establecimientos: z.number().int().nonnegative(),
    matricula_total: z.number().int().nonnegative(),
    concrecion_real_promedio: z.number().min(0).max(100),
    avance_declarado_promedio: z.number().min(0).max(100),
    cumplimiento_normativo_promedio: z.number().min(0).max(100),
    exposicion_utm_total: z.number().int().nonnegative(),
    exposicion_clp_total: z.number().int().nonnegative(),
    alertas_criticas_totales: z.number().int().nonnegative(),
    ejecucion_financiera_promedio: z.number().min(0).max(200),
    egresos_sin_pme_total_clp: z.number().int().nonnegative(),
  }),
  establecimientos: z.array(EstablecimientoRedSnapshotSchema),
  brechas_sistemicas: z.array(BrechaSistemicaRedSchema),
});
export type ResumenSostenedor = z.infer<typeof ResumenSostenedorSchema>;

// =============================================================================
// 9. CONTRATO FASE 4.2: HISTORIAL COMPARATIVO DE AUDITORÍAS IA
// =============================================================================

export const AuditoriaHistorialItemSchema = z.object({
  id: z.string(),
  fecha_iso: z.string(),
  etiqueta_corte: z.string(),
  mes_escolar: z.number().int().min(3).max(12),
  proveedor_ia: z.string(),
  coherencia_global: z.number().int().min(0).max(100),
  cumplimiento_normativo: z.number().int().min(0).max(100),
  coherencia_inclusiva: z.number().int().min(0).max(100),
  exposicion_utm_inicial: z.number().int().nonnegative(),
  exposicion_utm_vigente: z.number().int().nonnegative(),
  exposicion_utm_mitigada: z.number().int().nonnegative(),
  exposicion_clp_vigente: z.number().int().nonnegative(),
  hallazgos_totales: z.number().int().nonnegative(),
  hallazgos_criticos: z.number().int().nonnegative(),
  hallazgos_subsanados: z.number().int().nonnegative(),
  origen: z.enum(['d1', 'demo']),
});
export type AuditoriaHistorialItem = z.infer<typeof AuditoriaHistorialItemSchema>;

export const ComparacionAuditoriaRecienteSchema = z.object({
  fecha_anterior: z.string(),
  fecha_actual: z.string(),
  delta_coherencia_global: z.number().int(),
  delta_cumplimiento_normativo: z.number().int(),
  delta_coherencia_inclusiva: z.number().int(),
  delta_exposicion_utm: z.number().int(),
  utm_mitigadas_acumuladas: z.number().int().nonnegative(),
  tasa_subsanacion_pct: z.number().int().min(0).max(100),
});
export type ComparacionAuditoriaReciente = z.infer<typeof ComparacionAuditoriaRecienteSchema>;

export const HistorialAuditoriasResponseSchema = z.object({
  establecimiento_id: z.string(),
  modo_datos: z.enum(['d1', 'mixto', 'demo']),
  auditorias: z.array(AuditoriaHistorialItemSchema),
  comparacion_reciente: ComparacionAuditoriaRecienteSchema.nullable(),
});
export type HistorialAuditoriasResponse = z.infer<typeof HistorialAuditoriasResponseSchema>;

// =============================================================================
// 10. CONTRATO FASE 4.3: ROLES DE SESIÓN (SOSTENEDOR vs. DIRECTOR)
// =============================================================================

export const RolSesionSchema = z.enum(['SOSTENEDOR', 'DIRECTOR']);
export type RolSesion = z.infer<typeof RolSesionSchema>;

export const LoginMultiTenantSchema = z.object({
  email: z.string().trim().email('Ingresa un correo electrónico institucional válido'),
  password: z.string().min(1, 'Debes ingresar tu contraseña'),
});
export type LoginMultiTenant = z.infer<typeof LoginMultiTenantSchema>;

export const LoginClaveMaestraSchema = z
  .object({
    access_code: z.string().min(1, 'Debes ingresar la clave de acceso institucional'),
    rol: RolSesionSchema.default('SOSTENEDOR'),
    establecimiento_id: z.string().trim().min(1).nullable().optional(),
  })
  .refine(
    (data) =>
      data.rol !== 'DIRECTOR' ||
      Boolean(data.establecimiento_id && data.establecimiento_id.trim().length > 0),
    {
      message: 'Debes seleccionar el establecimiento asignado para iniciar sesión como Director.',
      path: ['establecimiento_id'],
    }
  );
export type LoginClaveMaestra = z.infer<typeof LoginClaveMaestraSchema>;

export const LoginRequestSchema = z.union([LoginMultiTenantSchema, LoginClaveMaestraSchema]);
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const EstadoSesionSchema = z.object({
  autenticado: z.boolean(),
  usuario_id: z.string().nullable(),
  email: z.string().nullable(),
  rol: RolSesionSchema.nullable(),
  establecimiento_id: z.string().nullable(),
  modo_fallback_local: z.boolean().optional(),
});
export type EstadoSesion = z.infer<typeof EstadoSesionSchema>;

// =============================================================================
// 11. CONTRATO FASE 5.1: GESTIÓN MULTI-TENANT (USUARIOS + BITÁCORA DE CAMBIOS)
// =============================================================================

export const CrearUsuarioInstitucionalSchema = z
  .object({
    email: z.string().trim().toLowerCase().email('Correo electrónico inválido'),
    nombre_completo: z.string().trim().min(3, 'El nombre completo debe tener al menos 3 caracteres').max(120),
    rol: RolSesionSchema,
    establecimiento_id: z.string().trim().min(1).nullable().optional(),
    password: z
      .string()
      .min(10, 'La contraseña debe tener al menos 10 caracteres')
      .max(128, 'La contraseña excede el largo máximo permitido'),
  })
  .refine(
    (data) =>
      data.rol !== 'DIRECTOR' ||
      Boolean(data.establecimiento_id && data.establecimiento_id.trim().length > 0),
    {
      message: 'Un usuario con rol DIRECTOR debe tener un establecimiento_id asignado.',
      path: ['establecimiento_id'],
    }
  );
export type CrearUsuarioInstitucional = z.infer<typeof CrearUsuarioInstitucionalSchema>;

export const ActualizarUsuarioInstitucionalSchema = z.object({
  activo: z.boolean().optional(),
  establecimiento_id: z.string().trim().min(1).nullable().optional(),
  nombre_completo: z.string().trim().min(3).max(120).optional(),
  password: z
    .string()
    .min(10, 'La nueva contraseña debe tener al menos 10 caracteres')
    .max(128)
    .optional(),
});
export type ActualizarUsuarioInstitucional = z.infer<typeof ActualizarUsuarioInstitucionalSchema>;

export const UsuarioInstitucionalPublicoSchema = z.object({
  id: z.string(),
  email: z.string(),
  nombre_completo: z.string(),
  rol: RolSesionSchema,
  establecimiento_id: z.string().nullable(),
  activo: z.boolean(),
  ultimo_acceso: z.string().nullable(),
  creado_en: z.string(),
  actualizado_en: z.string(),
});
export type UsuarioInstitucionalPublico = z.infer<typeof UsuarioInstitucionalPublicoSchema>;

export const BitacoraCambioItemSchema = z.object({
  id: z.string(),
  usuario_id: z.string().nullable(),
  usuario_email: z.string(),
  rol: z.string(),
  establecimiento_id: z.string().nullable(),
  accion: z.string(),
  entidad: z.string(),
  entidad_id: z.string().nullable(),
  detalle_json: z.string().nullable(),
  creado_en: z.string(),
});
export type BitacoraCambioItem = z.infer<typeof BitacoraCambioItemSchema>;



