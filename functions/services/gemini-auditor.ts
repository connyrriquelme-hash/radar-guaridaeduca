import {
  AuditoriaCoherenciaGeminiSchema,
  type AuditoriaCoherenciaGemini,
  type DocumentoExtraidoInput,
  type PerfilEstablecimiento,
} from '../../src/shared/contracts/radar-v2-contracts';

const GEMINI_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';

// JSON Schema estricto alineado 1:1 con AuditoriaCoherenciaGeminiSchema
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

function construirSystemInstruction(perfil: PerfilEstablecimiento, anioEscolar: number): string {
  const reglasDependencia =
    perfil.dependencia === 'PARTICULAR_PAGADO'
      ? 'ESTABLECIMIENTO PARTICULAR PAGADO: NO exigir Convenio SEP, PIE subvencionado (D.170), SAE, Consejo Escolar obligatorio ni Mercado Público. SÍ fiscalizar estrictamente Circulares 482/860, Circular 586 (DEC obligatorio para todos), Ley 21.801 ("Modo Aula"), Ley 21.809, Decreto 67, Decreto 83, PISE, Ley Karin y Ley 21.719.'
      : perfil.dependencia === 'MUNICIPAL_SLEP'
        ? 'ESTABLECIMIENTO MUNICIPAL / SLEP: Sujeto a Compras Públicas (Mercado Público), Consejo Escolar (D.24), SAE y Rendición SIE (SEP/PIE si están activos).'
        : 'ESTABLECIMIENTO PARTICULAR SUBVENCIONADO / ADM. DELEGADA: NO exigir Mercado Público (Ley 19.886), SÍ fiscalizar Rendición SIE, SAE, Consejo Escolar (D.24), y SEP/PIE según perfil activo.';

  return `Eres un Fiscalizador Jefe y Arquitecto Normativo de la Superintendencia de Educación de Chile (SIE) y MINEDUC especializado en auditoría documental cruzada escolar 2026.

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
4. LEY 21.809 (CONVIVENCIA Y BUEN TRATO): Verificar Coordinador de Convivencia con dedicación exclusiva, medidas de protección desde el día 1, suspensión cautelar máximo 15 días hábiles CON monitoreo pedagógico, investigación máximo 2 meses (60 días), notificación SIE/SEREMI dentro de 5 días hábiles en expulsiones/cancelaciones, prohibición estricta de sanciones disciplinarias en Educación Parvularia (si imparte parvularia), y actualización de PGCE al menos cada 4 años.
5. CONTRADICCIONES INTERDOCUMENTALES: Cruzar PEI, RICE, Decreto 67 (prohibición de eximición de asignaturas, obligatoriedad de comité de acompañamiento ante riesgo de repitencia), Decreto 83 (DUA) y PME.
6. VERIFICADORES DE PAPEL EN PME: Detectar acciones del PME que solo declaran listas de asistencia, facturas o fotografías (Nivel 1) sin indicadores de implementación (Nivel 2) o impacto en aprendizajes/clima (Nivel 3).
7. REGLA ANTI-ALUCINACIÓN ESTRICTA:
   - Cada hallazgo DEBE citar la página exacta presente en el texto (ej. "[PÁGINA 2]"), el artículo si existe (o "Omisión verificada") y un fragmento textual breve de máximo 35 palabras extraído literalmente del documento, o declarar explícitamente "Omisión verificada en el documento analizado".
   - Redacta una "clausula_remedial_consejo_escolar" formal, lista para copiar y someter a aprobación del Consejo Escolar.
   - Asigna "utm_max_estimada" según Art. 73 Ley 20.529 (Grave: 1000, Menos Grave: 500, Leve: 50, Gestión interna sin multa SIE directa: 0).
   - Todos los puntajes deben estar entre 0 y 100.`;
}

export class GeminiConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GeminiConfigError';
  }
}

export async function ejecutarAuditoriaGemini(
  apiKey: string | undefined,
  perfil: PerfilEstablecimiento,
  anioEscolar: number,
  documentos: DocumentoExtraidoInput[]
): Promise<AuditoriaCoherenciaGemini> {
  if (!apiKey || apiKey.trim() === '' || apiKey.includes('tu_api_key')) {
    throw new GeminiConfigError(
      'GEMINI_API_KEY no está configurada. Crea un archivo .dev.vars en la raíz con GEMINI_API_KEY="tu_clave" (en local) o configúrala como Secret en Cloudflare Pages.'
    );
  }

  const systemInstruction = construirSystemInstruction(perfil, anioEscolar);

  const cuerpoDocumentos = documentos
    .map(
      (doc) =>
        `==================== DOCUMENTO: ${doc.tipo_documento} (${doc.nombre_archivo} | ${doc.total_paginas} págs.) ====================\n${doc.texto_extraido.slice(0, 65000)}`
    )
    .join('\n\n');

  const userPrompt = `Audita exhaustivamente los siguientes ${documentos.length} documento(s) institucionales del establecimiento RBD ${perfil.rbd}-${perfil.dv_rbd} para el año escolar ${anioEscolar}. Devuelve exclusivamente el JSON estructurado conforme al esquema solicitado.\n\n${cuerpoDocumentos}`;

  const response = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      system_instruction: {
        parts: [{ text: systemInstruction }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: userPrompt }],
        },
      ],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
        responseSchema: GEMINI_RESPONSE_SCHEMA,
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => 'Error desconocido');
    throw new Error(`Error API Gemini (${response.status}): ${errText.slice(0, 400)}`);
  }

  const data = (await response.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{ text?: string }>;
      };
    }>;
  };

  const rawJsonText = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawJsonText) {
    throw new Error('La API de Gemini no devolvió contenido estructurado.');
  }

  const parsedJson: unknown = JSON.parse(rawJsonText);
  return AuditoriaCoherenciaGeminiSchema.parse(parsedJson);
}
