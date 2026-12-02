import { describe, expect, it } from 'vitest';
import {
  calcularConcrecionRealAccion,
  evaluarSaludInstitucional,
} from '../src/shared/engine/evaluador-institucional';
import {
  CATALOGO_NORMATIVO_CL_2026,
  DEMO_ESTABLECIMIENTOS,
} from '../src/shared/data/demo-establecimientos';

describe('evaluador-institucional (Motor determinístico SIE y PME)', () => {
  it('evalúa un escenario crítico (SLEP con brechas y descalces) con exposición UTM y semáforo ROJO', () => {
    const ctxCritico = DEMO_ESTABLECIMIENTOS.MUNICIPAL_SLEP;
    const res = evaluarSaludInstitucional(ctxCritico, CATALOGO_NORMATIVO_CL_2026);

    expect(res.semaforo_global).toBe('ROJO');
    expect(res.exposicion_sie_utm_max).toBeGreaterThan(0);
    expect(res.exposicion_sie_clp_max).toBe(res.exposicion_sie_utm_max * ctxCritico.utm_referencia_clp);
    expect(res.indice_concrecion_real_pct).toBeLessThanOrEqual(res.avance_pedagogico_bruto_pct);
    expect(res.alertas.some((a) => a.severidad === 'CRITICA')).toBe(true);
  });

  it('evalúa un escenario estable (100% cumplimiento normativo y evidencias N3) con exposición 0 UTM y semáforo VERDE', () => {
    const base = DEMO_ESTABLECIMIENTOS.PARTICULAR_PAGADO;
    const ctxEstable = {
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
        avance_pedagogico_pct: 90,
        presupuesto_ejecutado_clp: Math.round(a.presupuesto_planificado_clp * 0.85),
        evidencia_nivel_maximo: 3 as const,
      })),
    };

    const res = evaluarSaludInstitucional(ctxEstable, CATALOGO_NORMATIVO_CL_2026);

    expect(res.cumplimiento_normativo_pct).toBe(100);
    expect(res.exposicion_sie_utm_max).toBe(0);
    expect(res.indice_concrecion_real_pct).toBe(90);
    expect(res.semaforo_global).toBe('VERDE');
  });

  it('pondera correctamente la concreción real según nivel de evidencia (N0–N3)', () => {
    const accionBase = DEMO_ESTABLECIMIENTOS.MUNICIPAL_SLEP.acciones_pme[0];
    expect(calcularConcrecionRealAccion({ ...accionBase, avance_pedagogico_pct: 80, evidencia_nivel_maximo: 3 })).toBe(80);
    expect(calcularConcrecionRealAccion({ ...accionBase, avance_pedagogico_pct: 80, evidencia_nivel_maximo: 2 })).toBe(68);
    expect(calcularConcrecionRealAccion({ ...accionBase, avance_pedagogico_pct: 80, evidencia_nivel_maximo: 1 })).toBe(44);
    expect(calcularConcrecionRealAccion({ ...accionBase, avance_pedagogico_pct: 80, evidencia_nivel_maximo: 0 })).toBe(20);
  });
});
