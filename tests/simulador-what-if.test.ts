import { describe, expect, it } from 'vitest';
import {
  aplicarPresetWhatIf,
  calcularRutaOptimaMeta,
  crearSimulacionVacia,
  extraerBrechasSimulables,
  proyectarEscenarioWhatIf,
} from '../src/utils/simulador-what-if';
import { evaluarSaludInstitucional } from '../src/shared/engine/evaluador-institucional';
import {
  CATALOGO_NORMATIVO_CL_2026,
  DEMO_ESTABLECIMIENTOS,
} from '../src/shared/data/demo-establecimientos';

describe('simulador-what-if (Motor puro e inmutable de proyección)', () => {
  it('mantiene inmutabilidad total del contexto y diagnóstico original tras simular cambios', () => {
    const ctx = DEMO_ESTABLECIMIENTOS.MUNICIPAL_SLEP;
    const evalBase = evaluarSaludInstitucional(ctx, CATALOGO_NORMATIVO_CL_2026);
    const snapshotCtx = JSON.stringify(ctx);
    const snapshotEval = JSON.stringify(evalBase);

    const sim = aplicarPresetWhatIf(
      'cerrar-criticas',
      ctx,
      evalBase,
      CATALOGO_NORMATIVO_CL_2026
    );
    const simConNiveles = aplicarPresetWhatIf(
      'subir-n0-n1',
      ctx,
      evalBase,
      CATALOGO_NORMATIVO_CL_2026,
      sim
    );

    const proyeccion = proyectarEscenarioWhatIf(
      ctx,
      evalBase,
      CATALOGO_NORMATIVO_CL_2026,
      simConNiveles
    );

    expect(proyeccion.hayCambiosActivos).toBe(true);
    expect(JSON.stringify(ctx)).toBe(snapshotCtx);
    expect(JSON.stringify(evalBase)).toBe(snapshotEval);
  });

  it('incrementa % SIE y calcula correctamente utmEvitadas al resolver brechas críticas', () => {
    const ctx = DEMO_ESTABLECIMIENTOS.MUNICIPAL_SLEP;
    const evalBase = evaluarSaludInstitucional(ctx, CATALOGO_NORMATIVO_CL_2026);
    const brechas = extraerBrechasSimulables(ctx, evalBase, CATALOGO_NORMATIVO_CL_2026);
    expect(brechas.length).toBeGreaterThan(0);

    const sim = aplicarPresetWhatIf(
      'cerrar-criticas',
      ctx,
      evalBase,
      CATALOGO_NORMATIVO_CL_2026
    );
    const proyeccion = proyectarEscenarioWhatIf(ctx, evalBase, CATALOGO_NORMATIVO_CL_2026, sim);

    expect(proyeccion.brechasResueltasCount).toBeGreaterThan(0);
    expect(proyeccion.cumplimientoSimulado).toBeGreaterThanOrEqual(proyeccion.cumplimientoBase);
    expect(proyeccion.deltaCumplimiento).toBe(
      proyeccion.cumplimientoSimulado - proyeccion.cumplimientoBase
    );
    expect(proyeccion.utmEvitadas).toBeGreaterThan(0);
    expect(proyeccion.utmSimuladas).toBe(proyeccion.utmBase - proyeccion.utmEvitadas);
    expect(proyeccion.clpEvitados).toBe(proyeccion.utmEvitadas * ctx.utm_referencia_clp);
  });

  it('aplica el preset subir-n0-n1 elevando evidencias N0/N1 a N2 y restablece exactamente al valor base', () => {
    const ctx = DEMO_ESTABLECIMIENTOS.MUNICIPAL_SLEP;
    const evalBase = evaluarSaludInstitucional(ctx, CATALOGO_NORMATIVO_CL_2026);

    const simNiveles = aplicarPresetWhatIf(
      'subir-n0-n1',
      ctx,
      evalBase,
      CATALOGO_NORMATIVO_CL_2026
    );
    const proyNiveles = proyectarEscenarioWhatIf(
      ctx,
      evalBase,
      CATALOGO_NORMATIVO_CL_2026,
      simNiveles
    );

    expect(proyNiveles.distribucionNivelesSimulada[0]).toBe(0);
    expect(proyNiveles.distribucionNivelesSimulada[1]).toBe(0);
    expect(proyNiveles.concrecionSimulada).toBeGreaterThanOrEqual(proyNiveles.concrecionBase);

    // Restablecer al valor base exacto
    const proyBase = proyectarEscenarioWhatIf(
      ctx,
      evalBase,
      CATALOGO_NORMATIVO_CL_2026,
      crearSimulacionVacia()
    );
    expect(proyBase.hayCambiosActivos).toBe(false);
    expect(proyBase.cumplimientoSimulado).toBe(evalBase.cumplimiento_normativo_pct);
    expect(proyBase.utmSimuladas).toBe(evalBase.exposicion_sie_utm_max);
    expect(proyBase.utmEvitadas).toBe(0);
    expect(proyBase.deltaCumplimiento).toBe(0);
    expect(proyBase.deltaConcrecion).toBe(0);
  });

  it('maneja correctamente el caso borde con 0 brechas pendientes', () => {
    const base = DEMO_ESTABLECIMIENTOS.PARTICULAR_PAGADO;
    const ctxSinBrechas = {
      ...base,
      coordinador_convivencia_exclusivo: true,
      sesiones_consejo_escolar_realizadas: 4,
      movimientos_sie_sin_accion_pme_count: 0,
      movimientos_sie_sin_accion_pme_clp: 0,
      protocolos_activos: [],
      cursos_pie: [],
      cumplimiento_normas: CATALOGO_NORMATIVO_CL_2026.map((n) => ({
        codigo_norma: n.codigo,
        estado: 'CUMPLE' as const,
        porcentaje_avance: 100,
      })),
      acciones_pme: base.acciones_pme.map((a) => ({
        ...a,
        evidencia_nivel_maximo: 3 as const,
      })),
    };
    const evalBase = evaluarSaludInstitucional(ctxSinBrechas, CATALOGO_NORMATIVO_CL_2026);
    const brechas = extraerBrechasSimulables(ctxSinBrechas, evalBase, CATALOGO_NORMATIVO_CL_2026);

    expect(brechas).toHaveLength(0);

    const sim = aplicarPresetWhatIf(
      'cerrar-criticas',
      ctxSinBrechas,
      evalBase,
      CATALOGO_NORMATIVO_CL_2026
    );
    const proy = proyectarEscenarioWhatIf(ctxSinBrechas, evalBase, CATALOGO_NORMATIVO_CL_2026, sim);
    expect(proy.hayCambiosActivos).toBe(false);
    expect(proy.cumplimientoSimulado).toBe(100);
    expect(proy.utmEvitadas).toBe(0);
  });

  it('calcularRutaOptimaMeta selecciona el mínimo de brechas prioritarias para alcanzar la meta sin mutar entradas', () => {
    const ctx = DEMO_ESTABLECIMIENTOS.MUNICIPAL_SLEP;
    const evalBase = evaluarSaludInstitucional(ctx, CATALOGO_NORMATIVO_CL_2026);
    const snapshotCtx = JSON.stringify(ctx);
    const snapshotEval = JSON.stringify(evalBase);

    const ruta90 = calcularRutaOptimaMeta(ctx, evalBase, CATALOGO_NORMATIVO_CL_2026, 90);
    expect(ruta90.metaAlcanzada).toBe(true);
    expect(ruta90.yaSuperabaMeta).toBe(false);
    expect(ruta90.cumplimientoAlcanzado).toBeGreaterThanOrEqual(90);
    expect(ruta90.brechasSeleccionadas.length).toBeGreaterThan(0);
    expect(ruta90.utmEvitadas).toBeGreaterThan(0);

    // Verificar inmutabilidad
    expect(JSON.stringify(ctx)).toBe(snapshotCtx);
    expect(JSON.stringify(evalBase)).toBe(snapshotEval);

    // Caso cuando ya se supera la meta
    const rutaYaSuperada = calcularRutaOptimaMeta(
      ctx,
      evalBase,
      CATALOGO_NORMATIVO_CL_2026,
      Math.max(10, evalBase.cumplimiento_normativo_pct - 5)
    );
    expect(rutaYaSuperada.yaSuperabaMeta).toBe(true);
    expect(rutaYaSuperada.metaAlcanzada).toBe(true);
    expect(rutaYaSuperada.brechasSeleccionadas).toHaveLength(0);
    expect(rutaYaSuperada.utmEvitadas).toBe(0);

    // Caso con 0 brechas
    const base = DEMO_ESTABLECIMIENTOS.PARTICULAR_PAGADO;
    const ctxSinBrechas = {
      ...base,
      coordinador_convivencia_exclusivo: true,
      sesiones_consejo_escolar_realizadas: 4,
      movimientos_sie_sin_accion_pme_count: 0,
      movimientos_sie_sin_accion_pme_clp: 0,
      protocolos_activos: [],
      cursos_pie: [],
      cumplimiento_normas: CATALOGO_NORMATIVO_CL_2026.map((n) => ({
        codigo_norma: n.codigo,
        estado: 'CUMPLE' as const,
        porcentaje_avance: 100,
      })),
    };
    const evalSin = evaluarSaludInstitucional(ctxSinBrechas, CATALOGO_NORMATIVO_CL_2026);
    const rutaSin = calcularRutaOptimaMeta(ctxSinBrechas, evalSin, CATALOGO_NORMATIVO_CL_2026, 100);
    expect(rutaSin.brechasSeleccionadas).toHaveLength(0);
    expect(rutaSin.metaAlcanzada).toBe(true);
  });
});
