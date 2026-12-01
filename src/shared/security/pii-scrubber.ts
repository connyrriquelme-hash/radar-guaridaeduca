// =============================================================================
// PRIVACIDAD POR DISEÑO (LEY 21.719 CHILE)
// Sanitizador determinístico de PII ejecutado en cliente y reforzado en backend
// antes de enviar cualquier texto a la API de Gemini.
// =============================================================================

export interface EstadisticasPii {
  ruts: number;
  emails: number;
  telefonos: number;
  total: number;
}

export interface ResultadoSanitizacionPii {
  textoSanitizado: string;
  estadisticas: EstadisticasPii;
}

// RUT chileno con o sin puntos (ej. 12.345.678-9, 12345678-K, 9.876.543-0)
// Evita falsos positivos con años o números cortos exigiendo 7-8 dígitos + guión + DV
const REGEX_RUT_CHILENO = /\b\d{1,2}\.?\d{3}\.?\d{3}-[0-9kK]\b/g;

// Correos electrónicos personales/institucionales
const REGEX_EMAIL = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;

// Teléfonos chilenos: +56 9 1234 5678, +56912345678, +56 2 2345 6789, 9 8765 4321
const REGEX_TELEFONO_CL =
  /(?:\+?56[\s.-]?(?:9|2)[\s.-]?\d{4}[\s.-]?\d{4}\b|\b9[\s.-]\d{4}[\s.-]\d{4}\b)/g;

export function sanitizarPiiChileno(texto: string): ResultadoSanitizacionPii {
  let ruts = 0;
  let emails = 0;
  let telefonos = 0;

  let resultado = texto.replace(REGEX_RUT_CHILENO, () => {
    ruts += 1;
    return '[RUT_ANONIMIZADO]';
  });

  resultado = resultado.replace(REGEX_EMAIL, () => {
    emails += 1;
    return '[EMAIL_ANONIMIZADO]';
  });

  resultado = resultado.replace(REGEX_TELEFONO_CL, () => {
    telefonos += 1;
    return '[TEL_ANONIMIZADO]';
  });

  return {
    textoSanitizado: resultado,
    estadisticas: {
      ruts,
      emails,
      telefonos,
      total: ruts + emails + telefonos,
    },
  };
}

export function contienePosiblePiiEnCodigo(codigo: string): boolean {
  if (REGEX_RUT_CHILENO.test(codigo)) return true;
  if (REGEX_EMAIL.test(codigo)) return true;
  // Un código anonimizado válido no debe contener espacios ni nombres propios largos
  return /\s/.test(codigo.trim());
}
