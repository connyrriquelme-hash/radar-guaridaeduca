import {
  AuditoriaCoherenciaGeminiSchema,
  type AuditoriaCoherenciaGemini,
  type DocumentoExtraidoInput,
  type PerfilEstablecimiento,
} from '../../src/shared/contracts/radar-v2-contracts';
import type { AuthEnv } from '../middleware/auth';
import {
  compactarDocumentosParaGroq,
  invocarIaEstructurada,
} from './ai-provider';

// JSON Schema estricto alineado 1:1 con AuditoriaCoherenciaGeminiSchema (para respaldo Gemini)
const GEMINI_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  required: [
    'establecimiento_rbd',
    'anio_escolar',
    'puntaje_coherencia_global',
    'puntaje_cumplimiento_normativo',
    'puntaje_coherencia_inclusiva',
    'resumen_ejecutivo',
    'matriz_alineacion',
    'normas_derogadas_detectadas',
    'verificadores_pme_a_elevar',
    'hallazgos',
  ],
  properties: {
    establecimiento_rbd: { type: 'INTEGER' },
    anio_escolar: { type: 'INTEGER' },
    puntaje_coherencia_global: { type: 'INTEGER' },
    puntaje_cumplimiento_normativo: { type: 'INTEGER' },
    puntaje_coherencia_inclusiva: { type: 'INTEGER' },
    resumen_ejecutivo: { type: 'STRING' },
    matriz_alineacion: {
      type: 'OBJECT',
      required: [
        'pei_vs_pme_pct',
        'rice_vs_ley_21809_pct',
        'rice_vs_ley_21801_modo_aula_pct',
        'd67_vs_practica_evaluativa_pct',
      ],
      properties: {
        pei_vs_pme_pct: { type: 'INTEGER' },
        rice_vs_ley_21809_pct: { type: 'INTEGER' },
        rice_vs_ley_21801_modo_aula_pct: { type: 'INTEGER' },
        d67_vs_practica_evaluativa_pct: { type: 'INTEGER' },
      },
    },
    normas_derogadas_detectadas: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: [
          'norma_citada',
          'documento_origen',
          'referencia_pagina',
          'norma_vigente_reemplazo',
        ],
        properties: {
          norma_citada: { type: 'STRING' },
          documento_origen: {
            type: 'STRING',
            enum: ['PEI', 'RICE', 'REGLAMENTO_EVALUACION_D67', 'PME_PDF', 'PGCE'],
          },
          referencia_pagina: { type: 'STRING' },
          norma_vigente_reemplazo: { type: 'STRING' },
        },
      },
    },
    verificadores_pme_a_elevar: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: [
          'accion_o_referencia',
          'verificador_actual_papel',
          'nivel_actual',
          'propuesta_verificador_n2_n3',
          'referencia_pagina',
        ],
        properties: {
          accion_o_referencia: { type: 'STRING' },
          verificador_actual_papel: { type: 'STRING' },
          nivel_actual: { type: 'STRING', enum: ['NIVEL_0', 'NIVEL_1'] },
          propuesta_verificador_n2_n3: { type: 'STRING' },
          referencia_pagina: { type: 'STRING' },
        },
      },
    },
    hallazgos: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: [
          'codigo_hallazgo',
          'tipo_hallazgo',
          'severidad',
          'documento_origen',
          'referencia_pagina',
          'articulo_referencia',
          'norma_relacionada',
          'descripcion',
          'cita_textual_relevante',
          'recomendacion_accionable',
          'clausula_remedial_consejo_escolar',
          'cargo_responsable',
          'utm_max_estimada',
        ],
        properties: {
          codigo_hallazgo: { type: 'STRING' },
          tipo_hallazgo: {
            type: 'STRING',
            enum: [
              'CONTRADICCION_NORMATIVA',
              'VACIO_PROTOCOLO',
              'DESALINEACION_PEI_PME',
              'RIESGO_RENDICION_SIE',
              'OBSOLESCENCIA_LEGAL',
            ],
          },
          severidad: { type: 'STRING', enum: ['CRITICA', 'ALTA', 'MEDIA', 'BAJA'] },
          documento_origen: {
            type: 'STRING',
            enum: ['PEI', 'RICE', 'REGLAMENTO_EVALUACION_D67', 'PME_PDF', 'PGCE'],
          },
          referencia_pagina: { type: 'STRING' },
          articulo_referencia: { type: 'STRING' },
          norma_relacionada: { type: 'STRING' },
          descripcion: { type: 'STRING' },
          cita_textual_relevante: { type: 'STRING' },
          recomendacion_accionable: { type: 'STRING' },
          clausula_remedial_consejo_escolar: { type: 'STRING' },
          cargo_responsable: {
            type: 'STRING',
            enum: ['DIRECCION', 'UTP', 'INSPECTORIA', 'CONVIVENCIA', 'PIE', 'FINANZAS'],
          },
          utm_max_estimada: { type: 'INTEGER' },
        },
      },
    },
  },
};

const GROQ_SCHEMA_AUDITORIA_TEXTO = `{
  "establecimiento_rbd": number (entero),
  "anio_escolar": number (entero),
  "puntaje_coherencia_global": number (entero 0-100),
  "puntaje_cumplimiento_normativo": number (entero 0-100),
  "puntaje_coherencia_inclusiva": number (entero 0-100),
  "resumen_ejecutivo": string,
  "matriz_alineacion": {
    "pei_vs_pme_pct": number (entero 0-100),
    "rice_vs_ley_21809_pct": number (entero 0-100),
    "rice_vs_ley_21801_modo_aula_pct": number (entero 0-100),
    "d67_vs_practica_evaluativa_pct": number (entero 0-100)
  },
  "normas_derogadas_detectadas": [
    {
      "norma_citada": string,
      "documento_origen": "PEI" | "RICE" | "REGLAMENTO_EVALUACION_D67" | "PME_PDF" | "PGCE",
      "referencia_pagina": string,
      "norma_vigente_reemplazo": string
    }
  ],
  "verificadores_pme_a_elevar": [
    {
      "accion_o_referencia": string,
      "verificador_actual_papel": string,
      "nivel_actual": "NIVEL_0" | "NIVEL_1",
      "propuesta_verificador_n2_n3": string,
      "referencia_pagina": string
    }
  ],
  "hallazgos": [
    {
      "codigo_hallazgo": string,
      "tipo_hallazgo": "CONTRADICCION_NORMATIVA" | "VACIO_PROTOCOLO" | "DESALINEACION_PEI_PME" | "RIESGO_RENDICION_SIE" | "OBSOLESCENCIA_LEGAL",
      "severidad": "CRITICA" | "ALTA" | "MEDIA" | "BAJA",
      "documento_origen": "PEI" | "RICE" | "REGLAMENTO_EVALUACION_D67" | "PME_PDF" | "PGCE",
      "referencia_pagina": string,
      "articulo_referencia": string,
      "norma_relacionada": string,
      "descripcion": string,
      "cita_textual_relevante": string,
      "recomendacion_accionable": string,
      "clausula_remedial_consejo_escolar": string,
      "cargo_responsable": "DIRECCION" | "UTP" | "INSPECTORIA" | "CONVIVENCIA" | "PIE" | "FINANZAS",
      "utm_max_estimada": number (entero: 1000, 500, 50 o 0)
    }
  ]
}`;

function construirSystemInstruction(perfil: PerfilEstablecimiento, anioEscolar: number): string {
  const hoyIso = new Date().toISOString().slice(0, 10);

  const reglasDependencia =
    perfil.dependencia === 'PARTICULAR_PAGADO'
      ? 'ESTABLECIMIENTO PARTICULAR PAGADO: NO exigir Convenio SEP, PIE subvencionado (D.170), SAE, Consejo Escolar obligatorio ni Mercado Público. SÍ fiscalizar estrictamente Circulares 482/860, Circular 586 (DEC obligatorio para todos), Ley 21.801 ("Modo Aula"), Ley 21.809, Decreto 67, Decreto 83, PISE, Ley Karin y Ley 21.719.'
      : perfil.dependencia === 'MUNICIPAL_SLEP'
        ? 'ESTABLECIMIENTO MUNICIPAL / SLEP: Sujeto a Compras Públicas (Mercado Público), Consejo Escolar (D.24), SAE y Rendición SIE (SEP/PIE si están activos).'
        : 'ESTABLECIMIENTO PARTICULAR SUBVENCIONADO / ADM. DELEGADA: NO exigir Mercado Público (Ley 19.886), SÍ fiscalizar Rendición SIE, SAE, Consejo Escolar (D.24), y SEP/PIE según perfil activo.';

  return `Eres un Fiscalizador Jefe y Arquitecto Normativo de la Superintendencia de Educación de Chile (SIE) y MINEDUC especializado en auditoría documental cruzada escolar 2026.

FECHA ACTUAL DE AUDITORÍA (SERVIDOR): ${hoyIso}

PERFIL DEL ESTABLECIMIENTO AUDITADO:
- RBD: ${perfil.rbd}-${perfil.dv_rbd} | Nombre: ${perfil.nombre} | Año Escolar: ${anioEscolar}
- Dependencia: ${perfil.dependencia}
- Niveles: Parvularia=${perfil.imparte_parvularia}, Básica=${perfil.imparte_basica}, Media=${perfil.imparte_media}
- Programas: SEP=${perfil.tiene_convenio_sep}, PIE=${perfil.tiene_pie}, JEC=${perfil.tiene_jec}, SAE=${perfil.adscrito_sae}, ComprasPúblicas=${perfil.sujeto_compras_publicas}
- ${reglasDependencia}

CRITERIOS OBLIGATORIOS DE AUDITORÍA CRUZADA CHILE 2026:
1. NORMAS DEROGADAS: Detectar citas a Resoluciones Exentas 781/2025, 782/2025 o 202/2026 (derogadas por REX 324/2026). Las normas vigentes son Circular N° 482 SIE (Básica/Media) y Circular N° 860 SIE (Parvularia).
2. 7 PROTOCOLOS OBLIGATORIOS + CIRCULAR 586 (DEC): Verificar presencia de los 7 protocolos obligatorios y especialmente el Protocolo de Desregulación Emocional y Conductual (DEC - Circular 586 / Ley TEA 21.545), obligatorio para TODOS los establecimientos de Chile.
3. LEY 21.801 ("MODO AULA"): Verificar regulación de celulares respetando obligatoriamente las 5 excepciones legales (salud, NEE/TEA, emergencia, uso pedagógico autorizado, seguridad/traslado). Prohibiciones absolutas sin excepciones son ilegales.
4. LEY 21.809 (CONVIVENCIA Y BUEN TRATO): Verificar Coordinador de Convivencia Educativa con dedicación exclusiva, medidas de protección desde el día 1, suspensión cautelar máximo 15 días hábiles CON monitoreo pedagógico, investigación máximo 2 meses (60 días), notificación SIE/SEREMI dentro de 5 días hábiles en expulsiones/cancelaciones, prohibición estricta de sanciones disciplinarias en Educación Parvularia (si imparte parvularia), y actualización de PGCE al menos cada 4 años.
5. CONTRADICCIONES INTERDOCUMENTALES: Cruzar PEI, RICE, Decreto 67 (prohibición de eximición de asignaturas obligatorias, obligatoriedad de comité de acompañamiento ante riesgo de repitencia), Decreto 83 (DUA) y PME.
6. VERIFICADORES DE PAPEL EN PME: Detectar acciones del PME que solo declaran listas de asistencia, facturas o fotografías (Nivel 1) sin indicadores de implementación (Nivel 2) o impacto en aprendizajes/clima (Nivel 3).

REGLAS ANTI-FALSOS POSITIVOS (NORMATIVA CHILENA REAL — OBLIGATORIO):
1. RELIGIÓN VS. DECRETO 67: El Decreto 67 (Art. 5) prohíbe la eximición de asignaturas obligatorias del plan de estudios, pero NO aplica a la asignatura de Religión, cuya asistencia es optativa por decisión de las familias según el D.S. N° 924/1983. Nunca clasifiques como infracción grave ni de 1.000 UTM que un estudiante no curse Religión; como máximo, sugiere precisión terminológica ("no optan por Religión" en vez de "eximidos") usando severidad "BAJA" (equivalente a RECOMENDACIÓN) y "utm_max_estimada": 0.
2. SEPARACIÓN ESTRICTA DE DOCUMENTOS Y DOCUMENTOS NO CARGADOS:
   - PEI: Solo se auditan sellos, misión, visión, enfoque inclusivo y coherencia estratégica con PME/RICE/D.67. PROHIBIDO exigir al PEI que contenga los 7 protocolos obligatorios (Circ. 482/860), el protocolo DEC (Circ. 586), la regulación de celulares (Ley 21.801) o la designación del Coordinador de Convivencia (Ley 21.809). Jamás inventes obligaciones inexistentes como "reportes trimestrales de protocolos a la Superintendencia de Educación".
   - RICE: ÚNICO documento donde se auditan los 7 protocolos obligatorios (Circ. 482/860), DEC (Circ. 586), uso de celulares (Ley 21.801), debido proceso/sanciones y Coordinador de Convivencia (Ley 21.809). Si "RICE" NO figura en DOCUMENTOS EFECTIVAMENTE CARGADOS, PROHIBIDO emitir hallazgos ni multas UTM sobre esas materias; solo menciona en el resumen ejecutivo que el RICE no fue adjuntado para auditoría.
   - REGLAMENTO_EVALUACION_D67: ÚNICO documento donde se auditan calificación, evaluación formativa, promoción, repitencia y eximición (D.67). Si "REGLAMENTO_EVALUACION_D67" no fue cargado, no emitir hallazgos de D.67 salvo contradicción textual explícita en otro documento.
3. SEPARACIÓN ESTRICTA CIRCULAR 586 VS. LEY 21.809: La Circular N° 586 exige contar con protocolo de Desregulación Emocional y Conductual (DEC) y equipos de apoyo definidos; la exigencia de jornada completa y dedicación exclusiva de la Ley N° 21.809 corresponde exclusivamente al Coordinador de Convivencia Educativa (con su plazo legal de adecuación), jamás a un supuesto "Coordinador de DEC".
4. ATRIBUCIONES REALES DEL CONSEJO ESCOLAR (DECRETO 24): Salvo que el sostenedor le haya otorgado carácter resolutivo expreso, el Consejo Escolar es informativo y consultivo. Las cláusulas remediales NUNCA deben decir "El Consejo Escolar ordena...", "El Consejo Escolar aprueba..." ni "bajo apercibimiento de sanción administrativa"; redacta siempre que el Consejo Escolar "emita opinión consultiva para que la Dirección y el Sostenedor aprueben e implementen..." la modificación reglamentaria o acuerdo.
5. FECHAS DINÁMICAS SIN PLAZOS VENCIDOS: La fecha actual es ${hoyIso}. Está estrictamente prohibido proponer fechas límite anteriores a ${hoyIso} en las cláusulas remediales o recomendaciones.
6. RIGOR EN ESCALA UTM (ART. 73 LEY 20.529):
   - Reserva severidad "CRITICA" (infracción GRAVE: 501–1000 UTM) únicamente para omisiones o cláusulas abiertamente ilegales fiscalizables en el documento competente (falta de uno de los 7 protocolos obligatorios en el RICE, ausencia de debido proceso o aviso SIE en expulsiones en el RICE, sanciones disciplinarias en Parvularia, discriminación arbitraria o descalce de subvenciones).
   - Usa "ALTA" para infracciones MENOS GRAVES (51–500 UTM).
   - Mejoras de redacción, precisiones terminológicas o verificadores/indicadores débiles deben ir como "BAJA" (RECOMENDACIÓN, 0 UTM) o "MEDIA" (LEVE, 1–50 UTM).

REGLA ANTI-ALUCINACIÓN ESTRICTA:
- Cada hallazgo DEBE citar la página exacta presente en el texto (ej. "[PÁGINA 2]"), el artículo si existe (o "Omisión verificada") y un fragmento textual breve de máximo 35 palabras extraído literalmente del documento, o declarar explícitamente "Omisión verificada en el documento analizado".
- Redacta una "clausula_remedial_consejo_escolar" formal donde el Consejo Escolar emita opinión consultiva para que la Dirección y el Sostenedor aprueben e implementen el ajuste, sin fechas anteriores a ${hoyIso}.
- Todos los puntajes y "utm_max_estimada" deben ser números enteros (puntajes 0–100).`;
}

export async function ejecutarAuditoriaDocumentalIA(
  env: AuthEnv | undefined,
  perfil: PerfilEstablecimiento,
  anioEscolar: number,
  documentos: DocumentoExtraidoInput[]
): Promise<{
  auditoria: AuditoriaCoherenciaGemini;
  modelo_ia: string;
  proveedor: 'groq' | 'gemini';
}> {
  const systemPrompt = construirSystemInstruction(perfil, anioEscolar);

  const tiposCargados = documentos.map((d) => d.tipo_documento);

  const armarUserPrompt = (docsLista: DocumentoExtraidoInput[]): string => {
    const cuerpoDocumentos = docsLista
      .map(
        (doc) =>
          `==================== DOCUMENTO: ${doc.tipo_documento} (${doc.nombre_archivo} | ${doc.total_paginas} págs.) ====================\n${doc.texto_extraido}`
      )
      .join('\n\n');

    return `DOCUMENTOS EFECTIVAMENTE CARGADOS: [${tiposCargados.join(', ')}]
IMPORTANTE: Audita ÚNICAMENTE los documentos listados arriba según su ámbito legal estricto. NO imputes obligaciones del RICE al PEI ni emitas hallazgos sobre documentos no cargados.

Audita exhaustivamente los siguientes ${docsLista.length} documento(s) institucionales del establecimiento RBD ${perfil.rbd}-${perfil.dv_rbd} para el año escolar ${anioEscolar}. Devuelve exclusivamente el JSON estructurado conforme al esquema solicitado.\n\n${cuerpoDocumentos}`;
  };

  const docsGemini = documentos.map((d) => ({
    ...d,
    texto_extraido: d.texto_extraido.slice(0, 65000),
  }));

  const res = await invocarIaEstructurada({
    env,
    schema: AuditoriaCoherenciaGeminiSchema,
    schemaDescripcionJsonGroq: GROQ_SCHEMA_AUDITORIA_TEXTO,
    geminiResponseSchema: GEMINI_RESPONSE_SCHEMA,
    systemPrompt,
    userPrompt: armarUserPrompt(docsGemini),
    construirUserPromptGroq: (presupuestoDocsChars) =>
      armarUserPrompt(compactarDocumentosParaGroq(documentos, presupuestoDocsChars)),
    temperature: 0.1,
  });

  return {
    auditoria: res.data,
    modelo_ia: res.modelo_ia,
    proveedor: res.proveedor,
  };
}
