import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type {
  DocumentoExtraidoInput,
  DocumentoSeccionInput,
  TipoDocumentoAuditoria,
} from '../shared/contracts/radar-v2-contracts';
import {
  sanitizarPiiChileno,
  type EstadisticasPii,
} from '../shared/security/pii-scrubber';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface DocumentoProcesadoCliente extends DocumentoExtraidoInput {
  estadisticas_pii: EstadisticasPii;
  tamano_bytes: number;
}

async function calcularSha256Hex(data: ArrayBuffer | string): Promise<string> {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
  const hashBuffer = await crypto.subtle.digest('SHA-256', bytes);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function construirSeccionesDesdePaginas(
  paginas: { numero: number; texto: string }[],
  tipoDocumento: TipoDocumentoAuditoria
): Promise<DocumentoSeccionInput[]> {
  const secciones: DocumentoSeccionInput[] = [];
  const paginasPorBloque = 3;

  for (let i = 0; i < paginas.length; i += paginasPorBloque) {
    const bloque = paginas.slice(i, i + paginasPorBloque);
    const paginaInicio = bloque[0].numero;
    const paginaFin = bloque[bloque.length - 1].numero;
    const contenido = bloque.map((p) => `[PÁGINA ${p.numero}]\n${p.texto}`).join('\n\n');
    const sha256Seccion = await calcularSha256Hex(contenido);

    secciones.push({
      codigo_seccion: `${tipoDocumento}-P${paginaInicio}-P${paginaFin}`,
      titulo_seccion: `Bloque págs. ${paginaInicio}–${paginaFin}`,
      pagina_inicio: paginaInicio,
      pagina_fin: paginaFin,
      contenido_texto: contenido,
      sha256_seccion: sha256Seccion,
    });
  }

  return secciones;
}

export async function extraerDocumentoEnCliente(
  archivo: File,
  tipoDocumento: TipoDocumentoAuditoria
): Promise<DocumentoProcesadoCliente> {
  const nombre = archivo.name;
  const esPdf = nombre.toLowerCase().endsWith('.pdf') || archivo.type === 'application/pdf';
  const arrayBuffer = await archivo.arrayBuffer();
  const sha256Archivo = await calcularSha256Hex(arrayBuffer);

  const paginasCrudas: { numero: number; texto: string }[] = [];

  if (esPdf) {
    const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
    const pdf = await loadingTask.promise;

    for (let num = 1; num <= pdf.numPages; num++) {
      const page = await pdf.getPage(num);
      const textContent = await page.getTextContent();
      const textoPagina = textContent.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();

      paginasCrudas.push({
        numero: num,
        texto: textoPagina || '(Página sin texto seleccionable)',
      });
    }
  } else {
    // Soporte .txt / .md
    const textoPlano = new TextDecoder('utf-8').decode(arrayBuffer);
    const bloquesPorMarcador = textoPlano.split(/(?=\[PÁGINA\s+\d+\])/i).filter((b) => b.trim().length > 0);

    if (bloquesPorMarcador.length > 1) {
      bloquesPorMarcador.forEach((bloque, idx) => {
        const limpio = bloque.replace(/^\[PÁGINA\s+\d+\]\s*/i, '').trim();
        paginasCrudas.push({ numero: idx + 1, texto: limpio });
      });
    } else {
      // Dividir en páginas sintéticas de ~2500 caracteres para mantener trazabilidad
      const tamPagina = 2500;
      const total = Math.max(1, Math.ceil(textoPlano.length / tamPagina));
      for (let i = 0; i < total; i++) {
        paginasCrudas.push({
          numero: i + 1,
          texto: textoPlano.slice(i * tamPagina, (i + 1) * tamPagina).trim(),
        });
      }
    }
  }

  const textoMarcadoCrudo = paginasCrudas
    .map((p) => `[PÁGINA ${p.numero}]\n${p.texto}`)
    .join('\n\n');

  const { textoSanitizado, estadisticas } = sanitizarPiiChileno(textoMarcadoCrudo);

  const paginasSanitizadas = paginasCrudas.map((p) => ({
    numero: p.numero,
    texto: sanitizarPiiChileno(p.texto).textoSanitizado,
  }));

  const secciones = await construirSeccionesDesdePaginas(paginasSanitizadas, tipoDocumento);

  return {
    tipo_documento: tipoDocumento,
    nombre_archivo: nombre,
    total_paginas: paginasCrudas.length,
    sha256_archivo: sha256Archivo,
    texto_extraido: textoSanitizado,
    pii_anonimizado_count: estadisticas.total,
    estadisticas_pii: estadisticas,
    tamano_bytes: archivo.size,
    secciones,
  };
}

export async function procesarTextoSinteticoComoDocumento(
  tipoDocumento: TipoDocumentoAuditoria,
  nombreArchivo: string,
  totalPaginas: number,
  textoCrudo: string
): Promise<DocumentoProcesadoCliente> {
  const sha256Archivo = await calcularSha256Hex(textoCrudo);
  const { textoSanitizado, estadisticas } = sanitizarPiiChileno(textoCrudo);

  const bloques = textoSanitizado
    .split(/(?=\[PÁGINA\s+\d+\])/i)
    .filter((b) => b.trim().length > 0)
    .map((b, idx) => ({
      numero: idx + 1,
      texto: b.replace(/^\[PÁGINA\s+\d+\]\s*/i, '').trim(),
    }));

  const paginas = bloques.length > 0 ? bloques : [{ numero: 1, texto: textoSanitizado }];
  const secciones = await construirSeccionesDesdePaginas(paginas, tipoDocumento);

  return {
    tipo_documento: tipoDocumento,
    nombre_archivo: nombreArchivo,
    total_paginas: Math.max(totalPaginas, paginas.length),
    sha256_archivo: sha256Archivo,
    texto_extraido: textoSanitizado,
    pii_anonimizado_count: estadisticas.total,
    estadisticas_pii: estadisticas,
    tamano_bytes: new TextEncoder().encode(textoCrudo).length,
    secciones,
  };
}
