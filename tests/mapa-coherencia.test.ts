import { describe, expect, it } from 'vitest';
import {
  CATALOGO_NORMATIVO_CL_2026,
  DEMO_ESTABLECIMIENTOS,
} from '../src/shared/data/demo-establecimientos';
import { evaluarSaludInstitucional } from '../src/shared/engine/evaluador-institucional';
import {
  buscarEnPaletaComandos,
  construirIndicePaletaComandos,
  construirMapaCoherencia,
  normalizarTextoBusqueda,
  seleccionarCadenaCoherencia,
  type ItemComandoPaleta,
} from '../src/utils/mapa-coherencia';

describe('mapa-coherencia (trazabilidad y búsqueda Ctrl+K)', () => {
  const contextoBase = DEMO_ESTABLECIMIENTOS.MUNICIPAL_SLEP;
  const evaluacionBase = evaluarSaludInstitucional(contextoBase, CATALOGO_NORMATIVO_CL_2026);

  it('construye vínculos de forma determinista y cuenta eslabones rotos correctamente', () => {
    const mapa1 = construirMapaCoherencia(contextoBase, evaluacionBase, CATALOGO_NORMATIVO_CL_2026);
    const mapa2 = construirMapaCoherencia(contextoBase, evaluacionBase, CATALOGO_NORMATIVO_CL_2026);

    expect(mapa1.cadenas.length).toBeGreaterThan(0);
    expect(mapa1.cadenas.map((c) => c.id)).toEqual(mapa2.cadenas.map((c) => c.id));
    expect(mapa1.conteos.total).toBe(
      mapa1.conteos.rotos + mapa1.conteos.enConsolidacion + mapa1.conteos.completos
    );
    expect(mapa1.conteos.rotos).toBeGreaterThan(0);

    // Los eslabones rotos deben aparecer primero en el orden determinista
    const primerNoRotoIdx = mapa1.cadenas.findIndex((c) => c.estadoCadena !== 'ROTO');
    if (primerNoRotoIdx !== -1) {
      expect(primerNoRotoIdx).toBe(mapa1.conteos.rotos);
    }
  });

  it('realiza búsqueda insensible a tildes y mayúsculas para la paleta Ctrl + K', () => {
    expect(normalizarTextoBusqueda('  Evaluación  Desregulación  ')).toBe('evaluacion desregulacion');

    const accionesRapidas: ItemComandoPaleta[] = [
      {
        id: 'cmd:tema',
        categoria: 'ACCION_RAPIDA',
        titulo: 'Alternar Modo Claro / Oscuro',
        subtitulo: 'Cambia el tema visual de Radar Inclusivo',
        keywords: ['tema', 'claro', 'oscuro', 'diseno'],
        referenciaId: 'tema',
      },
    ];

    const indice = construirIndicePaletaComandos(
      contextoBase,
      CATALOGO_NORMATIVO_CL_2026,
      accionesRapidas
    );

    const resConTilde = buscarEnPaletaComandos(indice, 'Desregulación');
    const resSinTilde = buscarEnPaletaComandos(indice, 'desregulacion');
    expect(resConTilde.length).toBeGreaterThan(0);
    expect(resConTilde.map((r) => r.id)).toEqual(resSinTilde.map((r) => r.id));
    expect(resSinTilde.some((r) => r.referenciaId === 'SIE-CIRC-586-DEC')).toBe(true);

    const resTea = buscarEnPaletaComandos(indice, 'tea');
    expect(resTea.some((r) => r.referenciaId === 'SIE-CIRC-586-DEC')).toBe(true);

    const resRice = buscarEnPaletaComandos(indice, 'RICE');
    expect(resRice.some((r) => r.referenciaId === 'SIE-CIRC-482')).toBe(true);
  });

  it('resalta la cadena de una norma existente y maneja de forma segura IDs inexistentes', () => {
    const mapa = construirMapaCoherencia(contextoBase, evaluacionBase, CATALOGO_NORMATIVO_CL_2026);
    const cadenaObjetivo = mapa.cadenas[0];
    expect(cadenaObjetivo).toBeDefined();

    const selValida = seleccionarCadenaCoherencia(mapa, {
      tipo: 'NORMA',
      id: cadenaObjetivo.id,
    });
    expect(selValida.haySeleccion).toBe(true);
    expect(selValida.cadenaIds.has(cadenaObjetivo.id)).toBe(true);
    expect(selValida.cadenaPrincipal?.id).toBe(cadenaObjetivo.id);

    const selInexistente = seleccionarCadenaCoherencia(mapa, {
      tipo: 'NORMA',
      id: 'NORMA-QUE-NO-EXISTE-999',
    });
    expect(selInexistente.haySeleccion).toBe(false);
    expect(selInexistente.cadenaIds.size).toBe(0);
    expect(selInexistente.accionIds.size).toBe(0);
    expect(selInexistente.cadenaPrincipal).toBeNull();

    const selAccionInexistente = seleccionarCadenaCoherencia(mapa, {
      tipo: 'ACCION',
      id: 'acc-inexistente-999',
    });
    expect(selAccionInexistente.haySeleccion).toBe(false);
    expect(selAccionInexistente.accionPrincipal).toBeNull();
  });

  it('mantiene inmutabilidad absoluta sobre contexto, evaluación y catálogo de entrada', () => {
    const snapshotContexto = JSON.stringify(contextoBase);
    const snapshotEvaluacion = JSON.stringify(evaluacionBase);
    const snapshotCatalogo = JSON.stringify(CATALOGO_NORMATIVO_CL_2026);

    const mapa = construirMapaCoherencia(contextoBase, evaluacionBase, CATALOGO_NORMATIVO_CL_2026);
    // Mutar la salida no debe contaminar las entradas
    mapa.cadenas[0].norma.titulo = 'TITULO MUTADO';
    if (mapa.accionesPme[0]) {
      mapa.accionesPme[0].nombre = 'ACCION MUTADA';
    }

    expect(JSON.stringify(contextoBase)).toBe(snapshotContexto);
    expect(JSON.stringify(evaluacionBase)).toBe(snapshotEvaluacion);
    expect(JSON.stringify(CATALOGO_NORMATIVO_CL_2026)).toBe(snapshotCatalogo);
  });
});
