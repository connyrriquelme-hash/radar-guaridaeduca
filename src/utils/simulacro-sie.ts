import type {
  ContextoEvaluacionInstitucional,
  ObligacionNormativa,
  ResultadoEvaluacionInstitucional,
} from '../shared/contracts/radar-v2-contracts';
import {
  construirMapaCoherencia,
  type NivelCoherencia,
} from './mapa-coherencia';

export type EstadoItemSimulacro = 'PENDIENTE' | 'VERIFICADO' | 'BRECHA_CONFIRMADA';
export type MapaEstadosSimulacro = Record<string, EstadoItemSimulacro>;

export interface ItemSimulacroSie {
  codigoNorma: string;
  norma: ObligacionNormativa;
  nivel: NivelCoherencia;
  exposicionUtm: number;
  severidadSie: ObligacionNormativa['severidad_sie'];
  esCritico: boolean;
  estado: EstadoItemSimulacro;
  exigenciaFiscalizador: string;
  respaldoActual: string;
  accionCierreSugerida: string;
}

export interface ResumenSimulacroSie {
  items: ItemSimulacroSie[];
  indicePreparacion: number;
  puntosCriticosSinRespaldo: number;
  utmEnRiesgoActual: number;
  utmCubiertas: number;
  conteos: {
    total: number;
    pendientes: number;
    verificados: number;
    brechasConfirmadas: number;
  };
  accionesCierrePriorizadas: ItemSimulacroSie[];
}

const PESO_SEVERIDAD: Record<ObligacionNormativa['severidad_sie'], number> = {
  GRAVE: 3,
  MENOS_GRAVE: 2,
  LEVE: 1,
};

export function crearEstadoSimulacroInicial(
  contexto: ContextoEvaluacionInstitucional,
  evaluacion: ResultadoEvaluacionInstitucional,
  catalogo: readonly ObligacionNormativa[]
): MapaEstadosSimulacro {
  const mapa = construirMapaCoherencia(contexto, evaluacion, catalogo);
  const inicial: MapaEstadosSimulacro = {};
  for (const cadena of mapa.cadenas) {
    inicial[cadena.norma.codigo] =
      cadena.estadoCadena === 'COMPLETO' ? 'VERIFICADO' : 'PENDIENTE';
  }
  return inicial;
}

export function actualizarEstadoItemSimulacro(
  estados: Readonly<MapaEstadosSimulacro>,
  codigoNorma: string,
  nuevoEstado: EstadoItemSimulacro
): MapaEstadosSimulacro {
  return {
    ...estados,
    [codigoNorma]: nuevoEstado,
  };
}

export function evaluarSimulacroSie(
  contexto: ContextoEvaluacionInstitucional,
  evaluacion: ResultadoEvaluacionInstitucional,
  catalogo: readonly ObligacionNormativa[],
  estadosActuales?: Readonly<MapaEstadosSimulacro>
): ResumenSimulacroSie {
  const mapa = construirMapaCoherencia(contexto, evaluacion, catalogo);

  const items: ItemSimulacroSie[] = mapa.cadenas.map((cadena) => {
    const estadoPorDefecto: EstadoItemSimulacro =
      cadena.estadoCadena === 'COMPLETO' ? 'VERIFICADO' : 'PENDIENTE';
    const estado: EstadoItemSimulacro =
      estadosActuales?.[cadena.norma.codigo] ?? estadoPorDefecto;

    const exposicionUtm =
      cadena.exposicionUtm > 0 ? cadena.exposicionUtm : cadena.norma.utm_max;
    const esCritico =
      cadena.norma.severidad_sie === 'GRAVE' ||
      cadena.estadoCadena === 'ROTO' ||
      exposicionUtm >= 500;

    const accionCierreSugerida =
      cadena.estadoCadena === 'ROTO'
        ? `Subsanar brecha y cargar respaldo oficial en R2 para ${cadena.norma.codigo} (Nivel actual ${cadena.nivel}).`
        : cadena.nivel === 'N1'
          ? `Elevar evidencia de trámite (N1) a implementación verificable (N2/N3) antes de la visita SIE.`
          : `Mantener carpeta de verificación actualizada y disponible para inspección presencial.`;

    return {
      codigoNorma: cadena.norma.codigo,
      norma: { ...cadena.norma },
      nivel: cadena.nivel,
      exposicionUtm,
      severidadSie: cadena.norma.severidad_sie,
      esCritico,
      estado,
      exigenciaFiscalizador: cadena.norma.criterio_fiscalizacion_sie,
      respaldoActual: cadena.respaldo.detalle,
      accionCierreSugerida,
    };
  });

  // Ordenar lista general: brechas confirmadas -> pendientes críticos -> resto por UTM y severidad
  items.sort((a, b) => {
    const pesoEstado = (e: EstadoItemSimulacro) =>
      e === 'BRECHA_CONFIRMADA' ? 0 : e === 'PENDIENTE' ? 1 : 2;
    const diffEst = pesoEstado(a.estado) - pesoEstado(b.estado);
    if (diffEst !== 0) return diffEst;
    const diffSev = PESO_SEVERIDAD[b.severidadSie] - PESO_SEVERIDAD[a.severidadSie];
    if (diffSev !== 0) return diffSev;
    if (b.exposicionUtm !== a.exposicionUtm) return b.exposicionUtm - a.exposicionUtm;
    return a.codigoNorma.localeCompare(b.codigoNorma);
  });

  const total = items.length;
  const verificados = items.filter((i) => i.estado === 'VERIFICADO').length;
  const pendientes = items.filter((i) => i.estado === 'PENDIENTE').length;
  const brechasConfirmadas = items.filter((i) => i.estado === 'BRECHA_CONFIRMADA').length;

  const indicePreparacion = total > 0 ? Math.round((verificados / total) * 100) : 100;

  const puntosCriticosSinRespaldo = items.filter(
    (i) => i.esCritico && i.estado !== 'VERIFICADO'
  ).length;

  const utmEnRiesgoActual = items
    .filter((i) => i.estado !== 'VERIFICADO')
    .reduce((acc, i) => acc + i.exposicionUtm, 0);

  const utmCubiertas = items
    .filter((i) => i.estado === 'VERIFICADO')
    .reduce((acc, i) => acc + i.exposicionUtm, 0);

  const accionesCierrePriorizadas = items
    .filter((i) => i.estado !== 'VERIFICADO')
    .sort((a, b) => {
      const aBrecha = a.estado === 'BRECHA_CONFIRMADA' ? 1 : 0;
      const bBrecha = b.estado === 'BRECHA_CONFIRMADA' ? 1 : 0;
      if (bBrecha !== aBrecha) return bBrecha - aBrecha;
      const diffSev = PESO_SEVERIDAD[b.severidadSie] - PESO_SEVERIDAD[a.severidadSie];
      if (diffSev !== 0) return diffSev;
      if (b.exposicionUtm !== a.exposicionUtm) return b.exposicionUtm - a.exposicionUtm;
      return a.codigoNorma.localeCompare(b.codigoNorma);
    });

  return {
    items,
    indicePreparacion,
    puntosCriticosSinRespaldo,
    utmEnRiesgoActual,
    utmCubiertas,
    conteos: {
      total,
      pendientes,
      verificados,
      brechasConfirmadas,
    },
    accionesCierrePriorizadas,
  };
}
