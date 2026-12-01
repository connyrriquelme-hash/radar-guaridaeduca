import { z } from 'zod';
import {
  CsvAccionPmeRowSchema,
  CsvEficienciaInternaRowSchema,
  CsvMovimientoFinancieroRowSchema,
  CsvResultadoAprendizajeRowSchema,
  type CsvAccionPmeRow,
  type CsvEficienciaInternaRow,
  type CsvMovimientoFinancieroRow,
  type CsvResultadoAprendizajeRow,
} from '../shared/contracts/radar-v2-contracts';

export interface ErrorFilaCsv {
  fila: number;
  mensaje: string;
}

export interface ResultadoParseCsv<T> {
  filasValidas: T[];
  errores: ErrorFilaCsv[];
  totalFilas: number;
  delimitadorDetectado: ';' | ',';
}

// Normaliza números con formato chileno: "$18.500.000" -> 18500000, "84,6%" -> 84.6
function parseNumeroChileno(raw: string | undefined, esEntero = false): number {
  if (!raw) return 0;
  let s = raw.trim().replace(/[$%\s]/g, '');
  if (!s) return 0;

  if (esEntero) {
    // Eliminar separadores de miles (puntos o comas si hay 3 dígitos detrás)
    s = s.replace(/\./g, '').replace(/,\d+$/, '');
    const n = Number(s);
    return Number.isFinite(n) ? Math.round(n) : NaN;
  }

  // Si tiene coma decimal y punto de miles (ej. 1.234,5) o solo coma decimal (84,6)
  if (s.includes(',') && s.includes('.')) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (s.includes(',')) {
    s = s.replace(',', '.');
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

function detectarDelimitador(primeraLinea: string): ';' | ',' {
  const countSemi = (primeraLinea.match(/;/g) ?? []).length;
  const countComma = (primeraLinea.match(/,/g) ?? []).length;
  return countSemi >= countComma ? ';' : ',';
}

function parsearLineaCsv(linea: string, delimitador: ';' | ','): string[] {
  const campos: string[] = [];
  let actual = '';
  let enComillas = false;

  for (let i = 0; i < linea.length; i++) {
    const ch = linea[i];
    if (ch === '"') {
      if (enComillas && linea[i + 1] === '"') {
        actual += '"';
        i += 1;
      } else {
        enComillas = !enComillas;
      }
    } else if (ch === delimitador && !enComillas) {
      campos.push(actual.trim());
      actual = '';
    } else {
      actual += ch;
    }
  }
  campos.push(actual.trim());
  return campos;
}

function normalizarHeader(h: string): string {
  return h
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

function parsearTablaGenerica<T>(
  textoCrudo: string,
  mapRow: (obj: Record<string, string>) => unknown,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>
): ResultadoParseCsv<T> {
  const sinBom = textoCrudo.replace(/^\uFEFF/, '');
  const lineas = sinBom
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lineas.length < 2) {
    return {
      filasValidas: [],
      errores: [{ fila: 1, mensaje: 'El archivo CSV debe incluir encabezados y al menos una fila de datos.' }],
      totalFilas: 0,
      delimitadorDetectado: ';',
    };
  }

  const delimitador = detectarDelimitador(lineas[0]);
  const headers = parsearLineaCsv(lineas[0], delimitador).map(normalizarHeader);

  const filasValidas: T[] = [];
  const errores: ErrorFilaCsv[] = [];

  for (let i = 1; i < lineas.length; i++) {
    const valores = parsearLineaCsv(lineas[i], delimitador);
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = valores[idx] ?? '';
    });

    const candidato = mapRow(obj);
    const parsed = schema.safeParse(candidato);
    if (parsed.success) {
      filasValidas.push(parsed.data);
    } else {
      const msg = parsed.error.issues
        .map((iss) => `${iss.path.join('.')}: ${iss.message}`)
        .join(' | ');
      errores.push({ fila: i + 1, mensaje: msg });
    }
  }

  return {
    filasValidas,
    errores,
    totalFilas: lineas.length - 1,
    delimitadorDetectado: delimitador,
  };
}

// =============================================================================
// 1. PARSER CSV ACCIONES PME
// =============================================================================

export function parseCsvAccionesPme(texto: string): ResultadoParseCsv<CsvAccionPmeRow> {
  return parsearTablaGenerica(
    texto,
    (r) => ({
      codigo_accion: (r.codigo_accion || r.codigo || '').toUpperCase(),
      dimension: (r.dimension || '').toUpperCase(),
      objetivo_estrategico: r.objetivo_estrategico || r.objetivo || 'EID-2026',
      nombre: r.nombre || r.nombre_accion || '',
      cargo_responsable: (r.cargo_responsable || r.responsable || 'UTP').toUpperCase(),
      fuente_financiamiento: (r.fuente_financiamiento || r.fuente || 'SEP').toUpperCase(),
      tipo_gasto: (r.tipo_gasto || 'OPERACION').toUpperCase(),
      presupuesto_asignado_clp: parseNumeroChileno(
        r.presupuesto_asignado_clp || r.presupuesto_clp || r.presupuesto,
        true
      ),
      avance_pct: parseNumeroChileno(r.avance_pct || r.avance, true),
    }),
    CsvAccionPmeRowSchema
  );
}

// =============================================================================
// 2. PARSER CSV FINANZAS SIE
// =============================================================================

export function parseCsvFinanzasSie(texto: string): ResultadoParseCsv<CsvMovimientoFinancieroRow> {
  return parsearTablaGenerica(
    texto,
    (r) => ({
      fecha_gasto: r.fecha_gasto || r.fecha || '',
      codigo_accion_pme: (r.codigo_accion_pme || r.codigo_accion || '').toUpperCase(),
      fuente_financiamiento: (r.fuente_financiamiento || r.fuente || 'SEP').toUpperCase(),
      tipo_gasto: (r.tipo_gasto || 'OPERACION').toUpperCase(),
      rut_proveedor: r.rut_proveedor || r.rut_ate || '',
      modalidad_compra: (r.modalidad_compra || 'COMPRA_DIRECTA').toUpperCase(),
      numero_documento: r.numero_documento || r.n_documento || '',
      concepto: r.concepto || r.glosa || '',
      monto_clp: parseNumeroChileno(r.monto_clp || r.monto, true),
      estado_rendicion_sie: (r.estado_rendicion_sie || 'PENDIENTE').toUpperCase(),
    }),
    CsvMovimientoFinancieroRowSchema
  );
}

// =============================================================================
// 3. PARSER CSV EFICIENCIA INTERNA (SIGE) Y RESULTADOS DIA / SIMCE
// =============================================================================

export function parseCsvEficienciaInterna(texto: string): ResultadoParseCsv<CsvEficienciaInternaRow> {
  return parsearTablaGenerica(
    texto,
    (r) => ({
      periodo: (r.periodo || 'CIERRE_ANUAL').toUpperCase(),
      nivel_educativo: (r.nivel_educativo || r.nivel || 'BASICA').toUpperCase(),
      matricula_inicial: parseNumeroChileno(r.matricula_inicial, true),
      matricula_final: parseNumeroChileno(r.matricula_final, true),
      retiros: parseNumeroChileno(r.retiros, true),
      asistencia_promedio_pct: parseNumeroChileno(r.asistencia_promedio_pct || r.asistencia_pct),
      inasistencia_grave_pct: parseNumeroChileno(r.inasistencia_grave_pct),
      aprobacion_pct: parseNumeroChileno(r.aprobacion_pct),
      repitencia_pct: parseNumeroChileno(r.repitencia_pct),
    }),
    CsvEficienciaInternaRowSchema
  );
}

export function parseCsvResultadosAprendizaje(
  texto: string
): ResultadoParseCsv<CsvResultadoAprendizajeRow> {
  return parsearTablaGenerica(
    texto,
    (r) => ({
      instrumento: (r.instrumento || 'DIA_CIERRE').toUpperCase(),
      nivel_curso: r.nivel_curso || r.nivel || '4° Básico',
      asignatura: r.asignatura || r.area || 'Lectura',
      logro_pct: parseNumeroChileno(r.logro_pct || r.porcentaje_logro),
      pct_adecuado: parseNumeroChileno(r.pct_adecuado || r.adecuado),
      pct_elemental: parseNumeroChileno(r.pct_elemental || r.elemental),
      pct_insuficiente: parseNumeroChileno(r.pct_insuficiente || r.insuficiente),
    }),
    CsvResultadoAprendizajeRowSchema
  );
}

// =============================================================================
// 4. PLANTILLAS CSV DESCARGABLES (UTF-8 BOM + PUNTO Y COMA PARA EXCEL CHILE)
// =============================================================================

export const PLANTILLAS_CSV = {
  pme: {
    filename: 'plantilla_acciones_pme_2026.csv',
    content: [
      'codigo_accion;dimension;objetivo_estrategico;nombre;cargo_responsable;fuente_financiamiento;tipo_gasto;presupuesto_asignado_clp;avance_pct',
      'PME-GP-01;GESTION_PEDAGOGICA;EID-GP-4.2 Fortalecer comprensión lectora;Tutorías focalizadas lectura 1° ciclo;UTP;SEP;RRHH;24000000;82',
      'PME-CONV-01;CONVIVENCIA_ESCOLAR;EID-CONV-7.1 Promover clima de buen trato;Dupla psicosocial y mediación escolar;CONVIVENCIA;SEP;RRHH;32000000;76',
      'PME-REC-01;GESTION_RECURSOS;EID-REC-11.3 Recursos DUA en aula;Adquisición material didáctico inclusivo;PIE;PIE;EQUIPAMIENTO;14500000;60',
    ].join('\r\n'),
  },
  finanzas: {
    filename: 'plantilla_finanzas_sie_2026.csv',
    content: [
      'fecha_gasto;codigo_accion_pme;fuente_financiamiento;tipo_gasto;rut_proveedor;modalidad_compra;numero_documento;concepto;monto_clp;estado_rendicion_sie',
      '2026-04-15;PME-GP-01;SEP;RRHH;76.450.120-9;CONTRATO_DOTACION;LIQ-2026-04;Remuneración docentes tutores lectura abril;4800000;RENDIDO',
      '2026-05-20;;SEP;ATE;77.123.456-2;TRATO_DIRECTO;FAC-9912;Taller ATE sin código PME asignado (genera alerta descalce);3200000;OBSERVADO_SIE',
      '2026-06-10;PME-REC-01;PIE;EQUIPAMIENTO;76.987.654-1;CONVENIO_MARCO;FAC-4421;Set kits sensoriales DUA;2650000;RENDIDO',
    ].join('\r\n'),
  },
  eficiencia: {
    filename: 'plantilla_eficiencia_sige_2026.csv',
    content: [
      'periodo;nivel_educativo;matricula_inicial;matricula_final;retiros;asistencia_promedio_pct;inasistencia_grave_pct;aprobacion_pct;repitencia_pct',
      'MARZO;BASICA;640;640;0;91.2;8.4;98.0;2.0',
      'SEMESTRE_1;BASICA;640;632;8;88.5;12.1;95.4;4.6',
      'CIERRE_ANUAL;BASICA;640;628;12;89.8;10.5;96.8;3.2',
    ].join('\r\n'),
  },
  resultados: {
    filename: 'plantilla_resultados_dia_simce_2026.csv',
    content: [
      'instrumento;nivel_curso;asignatura;logro_pct;pct_adecuado;pct_elemental;pct_insuficiente',
      'DIA_INICIO;4° Básico;Lectura;54.2;24;41;35',
      'DIA_INTERMEDIO;4° Básico;Lectura;63.8;34;42;24',
      'DIA_CIERRE;4° Básico;Lectura;71.5;44;38;18',
      'DIA_INICIO;4° Básico;Matemática;48.5;19;38;43',
      'DIA_INTERMEDIO;4° Básico;Matemática;56.0;26;41;33',
      'DIA_CIERRE;4° Básico;Matemática;64.4;35;40;25',
    ].join('\r\n'),
  },
} as const;

export function descargarPlantillaCsv(clave: keyof typeof PLANTILLAS_CSV): void {
  const tpl = PLANTILLAS_CSV[clave];
  const blob = new Blob(['\uFEFF' + tpl.content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = tpl.filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
