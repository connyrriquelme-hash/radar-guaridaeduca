import { describe, expect, it } from 'vitest';
import {
  construirContentDispositionEvidencia,
  construirR2KeyEvidencia,
  MAX_EVIDENCIA_BYTES,
  sanitizarNombreArchivo,
  validarArchivoEvidencia,
} from '../functions/utils/evidencias-r2';

describe('evidencias-r2 (Validación de archivos y claves seguras para R2)', () => {
  it('acepta archivos PDF, PNG y JPG/JPEG dentro del límite de 10 MB', () => {
    const pdf = validarArchivoEvidencia({
      nombre: 'Acta Consejo Escolar N°2 (2026).pdf',
      contentType: 'application/pdf',
      tamanoBytes: 1_500_000,
    });
    expect(pdf.valido).toBe(true);
    if (pdf.valido) {
      expect(pdf.contentTypeNormalizado).toBe('application/pdf');
      expect(pdf.nombreSanitizado).toBe('Acta_Consejo_Escolar_N_2_2026.pdf');
    }

    const png = validarArchivoEvidencia({
      nombre: 'evidencia_aula.PNG',
      contentType: 'image/png',
      tamanoBytes: 250_000,
    });
    expect(png.valido).toBe(true);

    const jpg = validarArchivoEvidencia({
      nombre: 'firma-directora.jpeg',
      contentType: 'image/jpg',
      tamanoBytes: 400_000,
    });
    expect(jpg.valido).toBe(true);
    if (jpg.valido) {
      expect(jpg.contentTypeNormalizado).toBe('image/jpeg');
    }
  });

  it('rechaza archivos mayores a 10 MB, vacíos, MIME inválidos o extensión inconsistente', () => {
    const excedido = validarArchivoEvidencia({
      nombre: 'informe.pdf',
      contentType: 'application/pdf',
      tamanoBytes: MAX_EVIDENCIA_BYTES + 1,
    });
    expect(excedido.valido).toBe(false);

    const vacio = validarArchivoEvidencia({
      nombre: 'vacio.pdf',
      contentType: 'application/pdf',
      tamanoBytes: 0,
    });
    expect(vacio.valido).toBe(false);

    const exe = validarArchivoEvidencia({
      nombre: 'malicioso.exe',
      contentType: 'application/x-msdownload',
      tamanoBytes: 1024,
    });
    expect(exe.valido).toBe(false);

    const mismatch = validarArchivoEvidencia({
      nombre: 'falso.png',
      contentType: 'application/pdf',
      tamanoBytes: 1024,
    });
    expect(mismatch.valido).toBe(false);
  });

  it('sanitiza nombres con path traversal, acentos y construye clave R2 estructurada', () => {
    const limpio = sanitizarNombreArchivo('../../secreto\\Resolución Exenta #45 ñ.pdf');
    expect(limpio).toBe('Resolucion_Exenta_45_n.pdf');
    expect(limpio).not.toContain('..');
    expect(limpio).not.toContain('/');
    expect(limpio).not.toContain('\\');

    const key = construirR2KeyEvidencia({
      establecimientoId: 'estab-slep-01',
      entidadTipo: 'NORMA',
      entidadId: 'SIE-CIRC-482',
      uuid: '1234-abcd',
      nombreSanitizado: limpio,
    });
    expect(key).toBe('estab-slep-01/NORMA/SIE-CIRC-482/1234-abcd-Resolucion_Exenta_45_n.pdf');
  });

  it('construye Content-Disposition attachment por defecto e inline cuando se solicita vista previa', () => {
    expect(construirContentDispositionEvidencia('Acta_RICE_2026.pdf', false)).toBe(
      'attachment; filename="Acta_RICE_2026.pdf"'
    );
    expect(construirContentDispositionEvidencia('Acta_RICE_2026.pdf', true)).toBe(
      'inline; filename="Acta_RICE_2026.pdf"'
    );
    // Sanitiza comillas y saltos de línea para prevenir inyección de cabeceras
    expect(construirContentDispositionEvidencia('archivo"\r\nmalo.pdf', true)).toBe(
      'inline; filename="archivo___malo.pdf"'
    );
  });
});
