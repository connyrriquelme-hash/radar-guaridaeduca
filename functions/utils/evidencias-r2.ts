// =============================================================================
// UTILIDADES DE VALIDACIÓN Y CLAVES SEGURAS PARA EVIDENCIAS EN CLOUDFLARE R2
// Solo PDF, PNG y JPG/JPEG — Límite estricto de 10 MB
// =============================================================================

export const MAX_EVIDENCIA_BYTES = 10 * 1024 * 1024; // 10 MB

export const ENTIDAD_TIPOS_PERMITIDOS = ['NORMA', 'PME'] as const;
export type EntidadTipoEvidencia = (typeof ENTIDAD_TIPOS_PERMITIDOS)[number];

const MIME_A_EXTENSIONES: Record<string, readonly string[]> = {
  'application/pdf': ['.pdf'],
  'image/png': ['.png'],
  'image/jpeg': ['.jpg', '.jpeg'],
};

function normalizarMime(raw: string): string {
  const lower = raw.trim().toLowerCase().split(';')[0]?.trim() ?? '';
  if (lower === 'image/jpg') return 'image/jpeg';
  return lower;
}

export function sanitizarNombreArchivo(nombreOriginal: string): string {
  // Eliminar rutas (path traversal Windows/Unix)
  const soloNombre = nombreOriginal.replace(/\\/g, '/').split('/').pop() ?? '';

  // Normalizar tildes y eliminar diacríticos
  const sinAcentos = soloNombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  // Separar extensión de forma segura
  const lastDot = sinAcentos.lastIndexOf('.');
  const baseRaw = lastDot > 0 ? sinAcentos.slice(0, lastDot) : sinAcentos;
  const extRaw = lastDot > 0 ? sinAcentos.slice(lastDot).toLowerCase() : '';

  const baseLimpia = baseRaw
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 80);

  const extLimpia = extRaw.replace(/[^a-z0-9.]/g, '').slice(0, 10);

  const baseFinal = baseLimpia.length > 0 ? baseLimpia : 'evidencia';
  return extLimpia.startsWith('.') && extLimpia.length > 1
    ? `${baseFinal}${extLimpia}`
    : baseFinal;
}

export function validarArchivoEvidencia(params: {
  nombre: string;
  contentType: string;
  tamanoBytes: number;
}):
  | { valido: true; contentTypeNormalizado: string; nombreSanitizado: string }
  | { valido: false; error: string } {
  if (!Number.isFinite(params.tamanoBytes) || params.tamanoBytes <= 0) {
    return { valido: false, error: 'El archivo está vacío o tiene un tamaño inválido.' };
  }

  if (params.tamanoBytes > MAX_EVIDENCIA_BYTES) {
    return {
      valido: false,
      error: 'El archivo supera el límite máximo permitido de 10 MB.',
    };
  }

  const mime = normalizarMime(params.contentType);
  const extensionesValidas = MIME_A_EXTENSIONES[mime];
  if (!extensionesValidas) {
    return {
      valido: false,
      error: 'Formato no permitido. Solo se aceptan archivos PDF, PNG o JPG/JPEG.',
    };
  }

  const nombreSanitizado = sanitizarNombreArchivo(params.nombre);
  const lowerNombre = nombreSanitizado.toLowerCase();
  const extCoincide = extensionesValidas.some((ext) => lowerNombre.endsWith(ext));
  if (!extCoincide) {
    return {
      valido: false,
      error: `La extensión del archivo no coincide con el tipo declarado (${mime}). Solo se permiten .pdf, .png, .jpg o .jpeg.`,
    };
  }

  return {
    valido: true,
    contentTypeNormalizado: mime,
    nombreSanitizado,
  };
}

function sanitizarSegmentoClave(segmento: string): string {
  return segmento
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/\.{2,}/g, '_')
    .slice(0, 80);
}

export function construirR2KeyEvidencia(params: {
  establecimientoId: string;
  entidadTipo: EntidadTipoEvidencia;
  entidadId: string;
  uuid: string;
  nombreSanitizado: string;
}): string {
  const estab = sanitizarSegmentoClave(params.establecimientoId);
  const entidad = sanitizarSegmentoClave(params.entidadId);
  const uuid = sanitizarSegmentoClave(params.uuid);
  return `${estab}/${params.entidadTipo}/${entidad}/${uuid}-${params.nombreSanitizado}`;
}

export function construirContentDispositionEvidencia(
  nombreArchivo: string,
  inline = false
): string {
  const safeFilename = nombreArchivo.replace(/["\\\r\n]/g, '_');
  const tipo = inline ? 'inline' : 'attachment';
  return `${tipo}; filename="${safeFilename}"`;
}
