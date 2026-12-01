import { z } from 'zod';
import type { DocumentoExtraidoInput } from '../../src/shared/contracts/radar-v2-contracts';
import type { AuthEnv } from '../middleware/auth';

const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
const GEMINI_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';
const DEFAULT_GROQ_MODEL = 'llama-3.3-70b-versatile';

export type ProveedorIA = 'groq' | 'gemini' | 'ninguno';

export interface EstadoProveedorIA {
  groq_configurado: boolean;
  gemini_configurado: boolean;
  proveedor_ia_activo: ProveedorIA;
  modelo_ia_activo: string | null;
}

export class AiConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AiConfigError';
  }
}

export class AiProviderHttpError extends Error {
  public readonly status: number;
  public readonly codigo: string;

  constructor(message: string, status: number, codigo: string) {
    super(message);
    this.name = 'AiProviderHttpError';
    this.status = status;
    this.codigo = codigo;
  }
}

function esClaveValida(raw: string | undefined): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  return trimmed.length > 8 && !trimmed.includes('tu_api_key');
}

export function resolverEstadoProveedorIA(env?: AuthEnv): EstadoProveedorIA {
  const groqConfigurado = esClaveValida(env?.GROQ_API_KEY);
  const geminiConfigurado = esClaveValida(env?.GEMINI_API_KEY);
  const groqModel = env?.GROQ_MODEL?.trim() || DEFAULT_GROQ_MODEL;

  if (groqConfigurado) {
    return {
      groq_configurado: true,
      gemini_configurado: geminiConfigurado,
      proveedor_ia_activo: 'groq',
      modelo_ia_activo: `groq/${groqModel}`,
    };
  }

  if (geminiConfigurado) {
    return {
      groq_configurado: false,
      gemini_configurado: true,
      proveedor_ia_activo: 'gemini',
      modelo_ia_activo: 'gemini/gemini-2.5-flash',
    };
  }

  return {
    groq_configurado: false,
    gemini_configurado: false,
    proveedor_ia_activo: 'ninguno',
    modelo_ia_activo: null,
  };
}

// =============================================================================
// COMPACTACIÓN INTELIGENTE DE DOCUMENTOS PARA LÍMITE TPM DE GROQ
// Preserva siempre etiquetas [PÁGINA N] y prioriza bloques normativos clave
// =============================================================================

const KEYWORDS_NORMATIVAS_CL = [
  'protocolo',
  'dec',
  'desregulaci',
  'circular 482',
  'circular 586',
  'circular 860',
  '482',
  '586',
  '860',
  '781',
  '782',
  '324/2026',
  '202/2026',
  '21.801',
  '21801',
  'modo aula',
  'celular',
  'dispositivo',
  '21.809',
  '21809',
  'suspensi',
  'expulsi',
  'cancelaci',
  'parvularia',
  'evaluaci',
  'decreto 67',
  'd.67',
  'eximici',
  'repitencia',
  'dua',
  'decreto 83',
  'sanci',
  'debido proceso',
  'coordinador',
  'dedicaci',
  'pgce',
  'pise',
  'objetivo',
  'verificador',
  'medio de verificaci',
  'pme',
  'sep',
  'pie',
  'ate',
  'fudei',
];

const KEYWORDS_RICE_CRITICAS = [
  'protocolo',
  'desregulaci',
  'dec',
  '586',
  'celular',
  'dispositivo',
  '21.801',
  '21801',
  'convivencia',
  '21.809',
  '21809',
  'encargado',
  'coordinador',
  'expulsi',
  'cancelaci',
  '482',
  '860',
];

const PESOS_PRESUPUESTO_POR_TIPO: Record<DocumentoExtraidoInput['tipo_documento'], number> = {
  RICE: 0.45,
  REGLAMENTO_EVALUACION_D67: 0.2,
  PEI: 0.2,
  PME_PDF: 0.15,
  PGCE: 0.15,
};

function puntuarBloquePagina(
  texto: string,
  tipoDoc: DocumentoExtraidoInput['tipo_documento']
): number {
  const lower = texto.toLowerCase();
  let score = 0;

  if (tipoDoc === 'RICE') {
    for (const kw of KEYWORDS_RICE_CRITICAS) {
      if (lower.includes(kw)) score += 5;
    }
  }

  for (const kw of KEYWORDS_NORMATIVAS_CL) {
    if (lower.includes(kw)) score += 2;
  }

  if (/art[íi]culo\s+\d+|art\.\s*\d+/i.test(texto)) score += 3;
  if (/anexo|protocolo\s+de\s+actuaci/i.test(texto)) score += 4;
  return score;
}

export function calcularPresupuestoDocsGroq(
  env: AuthEnv | undefined,
  systemPromptLength: number
): number {
  const parsed = Number(env?.GROQ_MAX_CHARS ?? 20000);
  const GROQ_MAX_TOTAL_CHARS = Number.isFinite(parsed) && parsed > 4000 ? parsed : 20000;
  return Math.max(7500, GROQ_MAX_TOTAL_CHARS - systemPromptLength - 1200);
}

export function compactarDocumentosParaGroq(
  docs: DocumentoExtraidoInput[],
  presupuestoDocs = 12000
): DocumentoExtraidoInput[] {
  if (docs.length === 0) return [];

  const limiteTotal = Math.max(2000, Math.floor(presupuestoDocs));
  const totalActual = docs.reduce((acc, d) => acc + d.texto_extraido.length, 0);
  if (totalActual <= limiteTotal) {
    return docs;
  }

  // Distribución ponderada por tipo de documento normalizada al 100% de los docs cargados
  const sumaPesos = docs.reduce(
    (acc, d) => acc + (PESOS_PRESUPUESTO_POR_TIPO[d.tipo_documento] ?? 0.2),
    0
  );

  const cuotasPorDoc = docs.map((d) => {
    const peso = PESOS_PRESUPUESTO_POR_TIPO[d.tipo_documento] ?? 0.2;
    return Math.max(800, Math.floor((limiteTotal * peso) / sumaPesos));
  });

  const compactados = docs.map((doc, docIdx) => {
    const presupuestoPorDoc = cuotasPorDoc[docIdx];
    if (doc.texto_extraido.length <= presupuestoPorDoc) {
      return doc;
    }

    // Separar por bloques [PÁGINA N] conservando el encabezado exacto
    const bloques = doc.texto_extraido
      .split(/(?=\[PÁGINA\s+\d+\])/i)
      .map((b) => b.trim())
      .filter((b) => b.length > 0);

    if (bloques.length <= 1) {
      return {
        ...doc,
        texto_extraido: doc.texto_extraido.slice(0, presupuestoPorDoc),
      };
    }

    const evaluados = bloques.map((texto, idx) => ({
      idx,
      texto,
      // La página 1 recibe bono para mantener portada/marco legal
      score: puntuarBloquePagina(texto, doc.tipo_documento) + (idx === 0 ? 5 : 0),
    }));

    const ordenadosPorRelevancia = [...evaluados].sort(
      (a, b) => b.score - a.score || a.idx - b.idx
    );

    // Seleccionar páginas completas sin truncar protocolos críticos a la mitad
    const seleccionadosIdx = new Set<number>();
    let acumulado = 0;

    for (const item of ordenadosPorRelevancia) {
      const costo = item.texto.length + 2;
      if (acumulado + costo <= presupuestoPorDoc) {
        seleccionadosIdx.add(item.idx);
        acumulado += costo;
      } else if (seleccionadosIdx.size === 0) {
        seleccionadosIdx.add(item.idx);
        break;
      }
    }

    const bloquesElegidos = evaluados
      .filter((e) => seleccionadosIdx.has(e.idx))
      .sort((a, b) => a.idx - b.idx)
      .map((e) => e.texto);

    const textoCompactado =
      bloquesElegidos.length === 1
        ? bloquesElegidos[0].slice(0, presupuestoPorDoc)
        : bloquesElegidos.join('\n\n').slice(0, presupuestoPorDoc);

    return {
      ...doc,
      texto_extraido: textoCompactado,
    };
  });

  // Corte estricto final garantizando que la suma total nunca exceda presupuestoDocs
  let restante = limiteTotal;
  return compactados.map((doc) => {
    const topeSeguro = Math.max(0, Math.min(doc.texto_extraido.length, restante));
    const textoFinal =
      doc.texto_extraido.length > topeSeguro
        ? doc.texto_extraido.slice(0, topeSeguro)
        : doc.texto_extraido;
    restante = Math.max(0, restante - textoFinal.length);
    return { ...doc, texto_extraido: textoFinal };
  });
}

// =============================================================================
// INVOCACIÓN UNIFICADA DE IA CON STRUCTURED OUTPUT + REINTENTO ZOD EN GROQ
// =============================================================================

async function llamarGroqJson(
  apiKey: string,
  modelo: string,
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  temperature: number
): Promise<string> {
  const response = await fetch(GROQ_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: modelo,
      temperature,
      response_format: { type: 'json_object' },
      messages,
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    if (response.status === 429) {
      throw new AiProviderHttpError(
        'Groq alcanzó temporalmente su límite de tokens o solicitudes por minuto (HTTP 429). Espera 30–60 segundos o sube menos documentos simultáneos e intenta nuevamente.',
        429,
        'GROQ_RATE_LIMIT_429'
      );
    }
    if (response.status === 413) {
      throw new AiProviderHttpError(
        'El volumen de texto enviado excede el límite de tamaño por solicitud de Groq (HTTP 413). Intenta auditar 1 o 2 documentos a la vez.',
        413,
        'GROQ_PAYLOAD_TOO_LARGE_413'
      );
    }
    throw new AiProviderHttpError(
      `Error en proveedor Groq (${response.status}): ${errText.slice(0, 300)}`,
      502,
      'GROQ_UPSTREAM_ERROR'
    );
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };

  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new AiProviderHttpError(
      'Groq devolvió una respuesta vacía sin contenido JSON.',
      502,
      'GROQ_EMPTY_RESPONSE'
    );
  }

  return content;
}

async function llamarGeminiJson(
  apiKey: string,
  systemPrompt: string,
  userPrompt: string,
  geminiResponseSchema: Record<string, unknown>,
  temperature: number
): Promise<string> {
  const response = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature,
        responseMimeType: 'application/json',
        responseSchema: geminiResponseSchema,
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    if (response.status === 429) {
      throw new AiProviderHttpError(
        'Gemini alcanzó su límite temporal de solicitudes (HTTP 429). Intenta nuevamente en unos segundos.',
        429,
        'GEMINI_RATE_LIMIT_429'
      );
    }
    throw new AiProviderHttpError(
      `Error en proveedor Gemini (${response.status}): ${errText.slice(0, 300)}`,
      502,
      'GEMINI_UPSTREAM_ERROR'
    );
  }

  const data = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };

  const rawJsonText = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawJsonText) {
    throw new AiProviderHttpError(
      'La API de Gemini no devolvió contenido estructurado.',
      502,
      'GEMINI_EMPTY_RESPONSE'
    );
  }

  return rawJsonText;
}

function extraerJsonLimpio(texto: string): unknown {
  const limpio = texto
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  return JSON.parse(limpio);
}

export async function invocarIaEstructurada<T>(params: {
  env?: AuthEnv;
  schema: z.ZodType<T, z.ZodTypeDef, unknown>;
  schemaDescripcionJsonGroq: string;
  geminiResponseSchema: Record<string, unknown>;
  systemPrompt: string;
  userPrompt: string;
  /** Permite reconstruir userPrompt dinámicamente según el presupuesto de caracteres de Groq (y en reintento 413 al 60%) */
  construirUserPromptGroq?: (presupuestoDocsChars: number) => string;
  temperature?: number;
}): Promise<{ data: T; modelo_ia: string; proveedor: 'groq' | 'gemini' }> {
  const estado = resolverEstadoProveedorIA(params.env);
  const temperature = params.temperature ?? 0.1;

  if (estado.proveedor_ia_activo === 'ninguno') {
    throw new AiConfigError(
      'No hay ningún proveedor de IA configurado. Configura GROQ_API_KEY (recomendado) o GEMINI_API_KEY en .dev.vars (local) o como Secret en Cloudflare Pages.'
    );
  }

  if (estado.proveedor_ia_activo === 'groq') {
    const groqKey = params.env!.GROQ_API_KEY!.trim();
    const groqModel = params.env?.GROQ_MODEL?.trim() || DEFAULT_GROQ_MODEL;
    const systemConEsquema = `${params.systemPrompt}\n\nFORMATO DE SALIDA OBLIGATORIO (JSON ESTRICTO):\nDebes responder EXCLUSIVAMENTE con un objeto JSON válido que cumpla exactamente esta estructura, tipos y enums permitidos (sin texto adicional ni markdown):\n${params.schemaDescripcionJsonGroq}`;

    const presupuestoInicial = calcularPresupuestoDocsGroq(params.env, systemConEsquema.length);
    let userPromptActivo = params.construirUserPromptGroq
      ? params.construirUserPromptGroq(presupuestoInicial)
      : params.userPrompt.slice(0, presupuestoInicial + 1200);

    let messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      { role: 'system', content: systemConEsquema },
      { role: 'user', content: userPromptActivo },
    ];

    // Intento 1 con reintento automático transparente ante HTTP 413 (re-compactando al 60%)
    let raw1: string;
    try {
      raw1 = await llamarGroqJson(groqKey, groqModel, messages, temperature);
    } catch (err) {
      if (err instanceof AiProviderHttpError && err.status === 413) {
        const presupuestoReducido = Math.max(4500, Math.floor(presupuestoInicial * 0.6));
        userPromptActivo = params.construirUserPromptGroq
          ? params.construirUserPromptGroq(presupuestoReducido)
          : params.userPrompt.slice(0, presupuestoReducido);
        messages = [
          { role: 'system', content: systemConEsquema },
          { role: 'user', content: userPromptActivo },
        ];
        raw1 = await llamarGroqJson(groqKey, groqModel, messages, temperature);
      } else {
        throw err;
      }
    }

    let primerErrorZod = '';
    try {
      const parsed1 = params.schema.safeParse(extraerJsonLimpio(raw1));
      if (parsed1.success) {
        return {
          data: parsed1.data,
          modelo_ia: `groq/${groqModel}`,
          proveedor: 'groq',
        };
      }
      primerErrorZod = parsed1.error.issues
        .map((i) => `${i.path.join('.') || 'root'}: ${i.message}`)
        .join('; ');
    } catch (e) {
      primerErrorZod = e instanceof Error ? e.message : 'JSON mal formado';
    }

    // Reintento automático único enviando los errores de Zod a Groq para corrección
    const retryMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      ...messages,
      { role: 'assistant', content: raw1.slice(0, 4500) },
      {
        role: 'user',
        content: `Tu JSON anterior falló la validación estricta del esquema con los siguientes errores:\n${primerErrorZod}\n\nDevuelve nuevamente el objeto JSON COMPLETO y CORREGIDO respetando exactamente todos los nombres de campos, tipos (enteros sin decimales donde corresponda) y valores enum permitidos.`,
      },
    ];

    const raw2 = await llamarGroqJson(groqKey, groqModel, retryMessages, 0.05);
    const parsed2 = params.schema.safeParse(extraerJsonLimpio(raw2));
    if (!parsed2.success) {
      const detalle = parsed2.error.issues
        .slice(0, 5)
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ');
      throw new AiProviderHttpError(
        `El modelo Groq no logró ajustar la respuesta al esquema JSON esperado tras el reintento automático (${detalle}).`,
        502,
        'GROQ_ZOD_VALIDATION_FAILED'
      );
    }

    return {
      data: parsed2.data,
      modelo_ia: `groq/${groqModel}`,
      proveedor: 'groq',
    };
  }

  // Fallback opcional: Gemini 2.5 Flash
  const geminiKey = params.env!.GEMINI_API_KEY!.trim();
  const rawGemini = await llamarGeminiJson(
    geminiKey,
    params.systemPrompt,
    params.userPrompt,
    params.geminiResponseSchema,
    temperature
  );

  const parsedGemini = params.schema.parse(extraerJsonLimpio(rawGemini));
  return {
    data: parsedGemini,
    modelo_ia: 'gemini/gemini-2.5-flash',
    proveedor: 'gemini',
  };
}
