import { describe, expect, it } from 'vitest';
import {
  CATALOGO_NORMATIVO_CL_2026,
  DEMO_ESTABLECIMIENTOS,
} from '../src/shared/data/demo-establecimientos';
import { evaluarSaludInstitucional } from '../src/shared/engine/evaluador-institucional';
import {
  actualizarEstadoItemSimulacro,
  crearEstadoSimulacroInicial,
  evaluarSimulacroSie,
} from '../src/utils/simulacro-sie';

describe('simulacro-sie (Simulacro de Fiscalización SIE)', () => {
  const contexto = DEMO_ESTABLECIMIENTOS.MUNICIPAL_SLEP;
  const evaluacion = evaluarSaludInstitucional(contexto, CATALOGO_NORMATIVO_CL_2026);

  it('calcula el índice inicial de preparación y puntos críticos sin respaldo', () => {
    const estadosIniciales = crearEstadoSimulacroInicial(
      contexto,
      evaluacion,
      CATALOGO_NORMATIVO_CL_2026
    );
    const resumen = evaluarSimulacroSie(
      contexto,
      evaluacion,
      CATALOGO_NORMATIVO_CL_2026,
      estadosIniciales
    );

    expect(resumen.conteos.total).toBeGreaterThan(0);
    expect(resumen.indicePreparacion).toBeGreaterThanOrEqual(0);
    expect(resumen.indicePreparacion).toBeLessThanOrEqual(100);
    expect(resumen.conteos.pendientes).toBeGreaterThan(0);
    expect(resumen.puntosCriticosSinRespaldo).toBeGreaterThan(0);
    expect(resumen.utmEnRiesgoActual).toBeGreaterThan(0);
  });

  it('aumenta el índice de preparación y reduce UTM en riesgo al verificar puntos pendientes', () => {
    const estados0 = crearEstadoSimulacroInicial(
      contexto,
      evaluacion,
      CATALOGO_NORMATIVO_CL_2026
    );
    const res0 = evaluarSimulacroSie(contexto, evaluacion, CATALOGO_NORMATIVO_CL_2026, estados0);

    const pendientes = res0.items.filter((i) => i.estado === 'PENDIENTE');
    expect(pendientes.length).toBeGreaterThanOrEqual(2);

    const estados1 = actualizarEstadoItemSimulacro(estados0, pendientes[0].codigoNorma, 'VERIFICADO');
    const estados2 = actualizarEstadoItemSimulacro(estados1, pendientes[1].codigoNorma, 'VERIFICADO');

    const res2 = evaluarSimulacroSie(contexto, evaluacion, CATALOGO_NORMATIVO_CL_2026, estados2);

    expect(res2.conteos.verificados).toBe(res0.conteos.verificados + 2);
    expect(res2.indicePreparacion).toBeGreaterThan(res0.indicePreparacion);
    expect(res2.utmEnRiesgoActual).toBeLessThan(res0.utmEnRiesgoActual);
  });

  it('ordena la lista priorizada de cierre por brecha confirmada, severidad SIE y UTM', () => {
    const estados0 = crearEstadoSimulacroInicial(
      contexto,
      evaluacion,
      CATALOGO_NORMATIVO_CL_2026
    );
    const res0 = evaluarSimulacroSie(contexto, evaluacion, CATALOGO_NORMATIVO_CL_2026, estados0);

    const ultimoPendiente = res0.accionesCierrePriorizadas[res0.accionesCierrePriorizadas.length - 1];
    expect(ultimoPendiente).toBeDefined();

    // Al marcar un ítem como BRECHA_CONFIRMADA, debe escalar al primer puesto de prioridad
    const estadosConBrecha = actualizarEstadoItemSimulacro(
      estados0,
      ultimoPendiente.codigoNorma,
      'BRECHA_CONFIRMADA'
    );
    const resConBrecha = evaluarSimulacroSie(
      contexto,
      evaluacion,
      CATALOGO_NORMATIVO_CL_2026,
      estadosConBrecha
    );

    expect(resConBrecha.accionesCierrePriorizadas[0]?.codigoNorma).toBe(
      ultimoPendiente.codigoNorma
    );
    expect(resConBrecha.conteos.brechasConfirmadas).toBe(1);
  });

  it('mantiene inmutabilidad absoluta sobre entradas y mapa de estados', () => {
    const snapshotCtx = JSON.stringify(contexto);
    const snapshotEval = JSON.stringify(evaluacion);
    const estados0 = crearEstadoSimulacroInicial(
      contexto,
      evaluacion,
      CATALOGO_NORMATIVO_CL_2026
    );
    const snapshotEstados = JSON.stringify(estados0);

    const primerCodigo = Object.keys(estados0)[0];
    const estadosMod = actualizarEstadoItemSimulacro(estados0, primerCodigo, 'BRECHA_CONFIRMADA');
    const res = evaluarSimulacroSie(contexto, evaluacion, CATALOGO_NORMATIVO_CL_2026, estadosMod);

    res.items[0].norma.titulo = 'MUTADO';

    expect(JSON.stringify(estados0)).toBe(snapshotEstados);
    expect(JSON.stringify(contexto)).toBe(snapshotCtx);
    expect(JSON.stringify(evaluacion)).toBe(snapshotEval);
  });
});
