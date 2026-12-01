import {
  SintesisCierreAnualGeminiSchema,
  type AccionPmeSnapshot,
  type PerfilEstablecimiento,
  type ResultadoEvaluacionInstitucional,
  type ResumenCierreAnual,
  type SintesisCierreAnualGemini,
} from '../../src/shared/contracts/radar-v2-contracts';
import type { AuthEnv } from '../middleware/auth';
import { invocarIaEstructurada } from './ai-provider';

const CIERRE_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  required: [
    'establecimiento_rbd',
    'anio_escolar',
    'balance_dimensiones',
    'borrador_evaluacion_anual_mineduc',
    'borrador_cuenta_publica',
    'prioridades_estrategicas_proximo_anio',
  ],
  properties: {
    establecimiento_rbd: { type: 'INTEGER' },
    anio_escolar: { type: 'INTEGER' },
    balance_dimensiones: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: [
          'dimension',
          'nivel_concrecion_evaluado',
          'logros_sustentados_n2_n3',
          'nudos_criticos_reales',
        ],
        properties: {
          dimension: {
            type: 'STRING',
            enum: ['GESTION_PEDAGOGICA', 'LIDERAZGO', 'CONVIVENCIA_ESCOLAR', 'GESTION_RECURSOS'],
          },
          nivel_concrecion_evaluado: {
            type: 'STRING',
            enum: ['CRITICO', 'INICIAL', 'EN_DESARROLLO', 'CONSOLIDADO'],
          },
          logros_sustentados_n2_n3: { type: 'STRING' },
          nudos_criticos_reales: { type: 'STRING' },
        },
      },
    },
    borrador_evaluacion_anual_mineduc: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: [
          'codigo_accion',
          'nombre_accion',
          'decision_continuidad',
          'justificacion_tecnica_mineduc',
        ],
        properties: {
          codigo_accion: { type: 'STRING' },
          nombre_accion: { type: 'STRING' },
          decision_continuidad: {
            type: 'STRING',
            enum: ['MANTENER', 'REFORMULAR', 'POSTERGAR', 'ELIMINAR', 'CONCLUIDA'],
          },
          justificacion_tecnica_mineduc: { type: 'STRING' },
        },
      },
    },
    borrador_cuenta_publica: {
      type: 'OBJECT',
      required: [
        'gestion_pedagogica_y_resultados',
        'convivencia_y_clima',
        'gestion_recursos_y_subvenciones',
        'desafios_anio_siguiente',
      ],
      properties: {
        gestion_pedagogica_y_resultados: { type: 'STRING' },
        convivencia_y_clima: { type: 'STRING' },
        gestion_recursos_y_subvenciones: { type: 'STRING' },
        desafios_anio_siguiente: { type: 'STRING' },
      },
    },
    prioridades_estrategicas_proximo_anio: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: [
          'prioridad_num',
          'foco_estrategico',
          'brecha_dia_o_sie_origen',
          'cargo_responsable',
          'meta_sugerida',
        ],
        properties: {
          prioridad_num: { type: 'INTEGER' },
          foco_estrategico: { type: 'STRING' },
          brecha_dia_o_sie_origen: { type: 'STRING' },
          cargo_responsable: {
            type: 'STRING',
            enum: ['DIRECCION', 'UTP', 'INSPECTORIA', 'CONVIVENCIA', 'PIE', 'FINANZAS'],
          },
          meta_sugerida: { type: 'STRING' },
        },
      },
    },
  },
};

const GROQ_SCHEMA_CIERRE_TEXTO = `{
  "establecimiento_rbd": number (entero),
  "anio_escolar": number (entero),
  "balance_dimensiones": [
    {
      "dimension": "GESTION_PEDAGOGICA" | "LIDERAZGO" | "CONVIVENCIA_ESCOLAR" | "GESTION_RECURSOS",
      "nivel_concrecion_evaluado": "CRITICO" | "INICIAL" | "EN_DESARROLLO" | "CONSOLIDADO",
      "logros_sustentados_n2_n3": string,
      "nudos_criticos_reales": string
    }
  ],
  "borrador_evaluacion_anual_mineduc": [
    {
      "codigo_accion": string,
      "nombre_accion": string,
      "decision_continuidad": "MANTENER" | "REFORMULAR" | "POSTERGAR" | "ELIMINAR" | "CONCLUIDA",
      "justificacion_tecnica_mineduc": string
    }
  ],
  "borrador_cuenta_publica": {
    "gestion_pedagogica_y_resultados": string,
    "convivencia_y_clima": string,
    "gestion_recursos_y_subvenciones": string,
    "desafios_anio_siguiente": string
  },
  "prioridades_estrategicas_proximo_anio": [
    {
      "prioridad_num": number (entero 1..5),
      "foco_estrategico": string,
      "brecha_dia_o_sie_origen": string,
      "cargo_responsable": "DIRECCION" | "UTP" | "INSPECTORIA" | "CONVIVENCIA" | "PIE" | "FINANZAS",
      "meta_sugerida": string
    }
  ]
}`;

export async function generarSintesisCierreIA(
  env: AuthEnv | undefined,
  params: {
    perfil: PerfilEstablecimiento;
    anio_escolar: number;
    evaluacion: ResultadoEvaluacionInstitucional;
    resumen_cierre: ResumenCierreAnual;
    acciones_pme: AccionPmeSnapshot[];
  }
): Promise<{
  sintesis: SintesisCierreAnualGemini;
  modelo_ia: string;
  proveedor: 'groq' | 'gemini';
}> {
  // Solo se envían indicadores agregados determinísticos (CERO datos personales — Ley 21.719)
  const payloadAgregado = {
    establecimiento: {
      rbd: params.perfil.rbd,
      dependencia: params.perfil.dependencia,
      matricula: params.perfil.matricula_actual,
      sep: params.perfil.tiene_convenio_sep,
      pie: params.perfil.tiene_pie,
    },
    kpis_anuales: {
      concrecion_real_pct: params.evaluacion.indice_concrecion_real_pct,
      avance_bruto_pct: params.evaluacion.avance_pedagogico_bruto_pct,
      ejecucion_financiera_pct: params.evaluacion.ejecucion_financiera_global_pct,
      cumplimiento_normativo_pct: params.evaluacion.cumplimiento_normativo_pct,
      exposicion_sie_utm_max: params.evaluacion.exposicion_sie_utm_max,
      semaforo_global: params.evaluacion.semaforo_global,
    },
    matriz_dimensiones: params.resumen_cierre.matriz_concrecion_dimensiones,
    balance_fuentes: params.resumen_cierre.balance_fuentes,
    descalce_sie_count: params.resumen_cierre.gastos_sin_accion_pme.length,
    trayectoria_dia: params.resumen_cierre.trayectoria_dia,
    eficiencia_interna: params.resumen_cierre.eficiencia_interna,
    alertas_principales: params.evaluacion.alertas.slice(0, 8).map((a) => ({
      severidad: a.severidad,
      cargo: a.cargo_responsable,
      titulo: a.titulo,
      utm_max: a.utm_max,
    })),
    acciones_bajo_75_o_riesgo: params.acciones_pme
      .filter((a) => {
        const pctFin =
          a.presupuesto_planificado_clp > 0
            ? (a.presupuesto_ejecutado_clp / a.presupuesto_planificado_clp) * 100
            : 0;
        return (
          a.avance_pedagogico_pct < 75 ||
          (pctFin >= 80 && a.avance_pedagogico_pct < 50) ||
          a.evidencia_nivel_maximo <= 1
        );
      })
      .map((a) => ({
        codigo_accion: a.codigo_accion,
        nombre: a.nombre,
        dimension: a.dimension,
        avance_pedagogico_pct: a.avance_pedagogico_pct,
        evidencia_nivel: a.evidencia_nivel_maximo,
        presupuesto_planificado_clp: a.presupuesto_planificado_clp,
        presupuesto_ejecutado_clp: a.presupuesto_ejecutado_clp,
      })),
  };

  const systemPrompt = `Eres un Consultor Senior en Gestión Escolar Chilena (PME MINEDUC, EID, Cuenta Pública Ley 20.529 y Rendición SIE).
Debes generar un Dossier de Cierre Anual PME y Borrador de Cuenta Pública para el establecimiento RBD ${params.perfil.rbd} (${params.perfil.dependencia}, Año ${params.anio_escolar}) basándote EXCLUSIVAMENTE en los datos agregados provistos.
Reglas:
1. Redacta en español formal de Chile, listo para copiar a la Plataforma PME de MINEDUC y presentar al Consejo Escolar.
2. En balance_dimensiones cubre las 4 dimensiones PME diferenciando logros sustentados en evidencias N2/N3 de nudos críticos reales.
3. En borrador_evaluacion_anual_mineduc incluye una justificación técnica rigurosa y decisión de continuidad (MANTENER, REFORMULAR, POSTERGAR, ELIMINAR o CONCLUIDA) para cada acción en riesgo o bajo 75%.
4. En borrador_cuenta_publica respeta la estructura oficial de 4 secciones (Gestión Pedagógica y Resultados, Convivencia y Clima, Gestión de Recursos/Subvenciones y Desafíos Año Siguiente).
5. En prioridades_estrategicas_proximo_anio entrega exactamente 5 prioridades numeradas del 1 al 5 cruzando brechas DIA + alertas SIE.
6. No inventes cifras que no estén en el JSON entregado.`;

  const userPrompt = `Genera el Dossier de Cierre Anual PME y Borrador de Cuenta Pública con base en este resumen determinístico:\n${JSON.stringify(payloadAgregado)}`;

  const res = await invocarIaEstructurada({
    env,
    schema: SintesisCierreAnualGeminiSchema,
    schemaDescripcionJsonGroq: GROQ_SCHEMA_CIERRE_TEXTO,
    geminiResponseSchema: CIERRE_RESPONSE_SCHEMA,
    systemPrompt,
    userPrompt,
    temperature: 0.1,
  });

  return {
    sintesis: res.data,
    modelo_ia: res.modelo_ia,
    proveedor: res.proveedor,
  };
}
