import { describe, expect, it } from 'vitest';
import {
  contienePosiblePiiEnCodigo,
  sanitizarPiiChileno,
} from '../src/shared/security/pii-scrubber';

describe('pii-scrubber (Privacidad por Diseño — Ley 21.719)', () => {
  it('redacta RUTs chilenos con y sin puntos, correos y teléfonos preservando texto normativo', () => {
    const entrada =
      'Acta Consejo Escolar (Decreto 24, Ley 21.809): apoderado RUT 12.345.678-9 y 18765432-K, ' +
      'correo contacto.apoderado@colegio.cl, fono +56 9 8765 4321 y 9 1234 5678. ' +
      'Se aplica Circular 482 de la Superintendencia de Educación.';

    const res = sanitizarPiiChileno(entrada);

    expect(res.textoSanitizado).not.toContain('12.345.678-9');
    expect(res.textoSanitizado).not.toContain('18765432-K');
    expect(res.textoSanitizado).not.toContain('contacto.apoderado@colegio.cl');
    expect(res.textoSanitizado).not.toContain('+56 9 8765 4321');
    expect(res.textoSanitizado).not.toContain('9 1234 5678');

    expect(res.textoSanitizado).toContain('[RUT_ANONIMIZADO]');
    expect(res.textoSanitizado).toContain('[EMAIL_ANONIMIZADO]');
    expect(res.textoSanitizado).toContain('[TEL_ANONIMIZADO]');

    // Preserva referencias legales chilenas intactas
    expect(res.textoSanitizado).toContain('Decreto 24');
    expect(res.textoSanitizado).toContain('Ley 21.809');
    expect(res.textoSanitizado).toContain('Circular 482');

    expect(res.estadisticas.ruts).toBe(2);
    expect(res.estadisticas.emails).toBe(1);
    expect(res.estadisticas.telefonos).toBe(2);
    expect(res.estadisticas.total).toBe(5);
  });

  it('detecta posible PII en códigos de caso anonimizado', () => {
    expect(contienePosiblePiiEnCodigo('CONV-2026-001')).toBe(false);
    expect(contienePosiblePiiEnCodigo('12.345.678-9')).toBe(true);
    expect(contienePosiblePiiEnCodigo('alumno@mail.cl')).toBe(true);
    expect(contienePosiblePiiEnCodigo('Juan Perez 5B')).toBe(true);
  });
});
