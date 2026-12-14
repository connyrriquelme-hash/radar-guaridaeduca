import type {
  AccionPmeSnapshot,
  AlertaRiesgoInstitucional,
  ContextoEvaluacionInstitucional,
  DimensionPme,
  ObligacionNormativa,
  ResultadoEvaluacionInstitucional,
} from '../shared/contracts/radar-v2-contracts';
import { filtrarMatrizNormativa } from '../shared/engine/evaluador-institucional';

export type NivelCoherencia = 'N0' | 'N1' | 'N2' | 'N3';
export type EstadoCadenaCoherencia = 'ROTO' | 'EN_CONSOLIDACION' | 'COMPLETO';
export type EstadoRespaldoNodo = 'CUBIERTO' | 'PARCIAL' | 'SIN_RESPALDO';

export interface RespaldoCoherencia {
  estado: EstadoRespaldoNodo;
  etiqueta: string;
  detalle: string;
}

export interface CadenaCoherencia {
  id: string;
  norma: ObligacionNormativa;
  estadoNorma: 'CUMPLE' | 'EN_PROCESO' | 'INCUMPLIMIENTO' | 'NO_APLICA' | 'PENDIENTE' | 'NO_VERIFICADO';
  alertasActivas: AlertaRiesgoInstitucional[];
  dimensionPme: DimensionPme;
  nivel: NivelCoherencia;
  accionesVinculadas: AccionPmeSnapshot[];
  respaldo: RespaldoCoherencia;
  estadoCadena: EstadoCadenaCoherencia;
  diagnostico: string;
  exposicionUtm: number;
}

export interface ResumenMapaCoherencia {
  cadenas: CadenaCoherencia[];
  accionesPme: AccionPmeSnapshot[];
  conteos: {
    total: number;
    rotos: number;
    enConsolidacion: number;
    completos: number;
  };
}

export interface SeleccionMapaCoherencia {
  tipo: 'NORMA' | 'ACCION';
  id: string;
}

export interface ResultadoSeleccionMapa {
  haySeleccion: boolean;
  cadenaIds: Set<string>;
  accionIds: Set<string>;
  cadenaPrincipal: CadenaCoherencia | null;
  accionPrincipal: AccionPmeSnapshot | null;
}

export type CategoriaComandoPaleta = 'NORMA' | 'ACCION_PME' | 'ACCION_RAPIDA';

export interface ItemComandoPaleta {
  id: string;
  categoria: CategoriaComandoPaleta;
  titulo: string;
  subtitulo: string;
  badge?: string;
  keywords: string[];
  referenciaId: string;
}

export function normalizarTextoBusqueda(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function mapearAmbitoADimensionPme(
  ambito: ObligacionNormativa['ambito']
): DimensionPme {
  switch (ambito) {
    case 'CONVIVENCIA':
      return 'CONVIVENCIA_ESCOLAR';
    case 'CURRICULAR_EVALUACION':
    case 'INCLUSION_PIE':
      return 'GESTION_PEDAGOGICA';
    case 'FINANZAS_SIE':
    case 'LABORAL_DATOS':
    case 'INFRAESTRUCTURA_SEGURIDAD':
      return 'GESTION_RECURSOS';
    case 'GOBERNANZA':
      return 'LIDERAZGO';
  }
}

function seleccionarAccionesParaNorma(
  norma: ObligacionNormativa,
  dimensionPme: DimensionPme,
  acciones: readonly AccionPmeSnapshot[]
): AccionPmeSnapshot[] {
  const enDimension = acciones.filter((a) => a.dimension === dimensionPme);
  if (enDimension.length === 0) return [];

  const porCargo = enDimension.filter((a) => a.cargo_responsable === norma.cargo_responsable);
  if (porCargo.length > 0) {
    return porCargo.map((a) => ({ ...a }));
  }

  return enDimension.map((a) => ({ ...a }));
}

function calcularNivelCoherencia(
  estadoNorma: CadenaCoherencia['estadoNorma'],
  alertasActivas: readonly AlertaRiesgoInstitucional[],
  accionesVinculadas: readonly AccionPmeSnapshot[]
): NivelCoherencia {
  const tieneCritica = alertasActivas.some((a) => a.severidad === 'CRITICA');
  if (estadoNorma === 'INCUMPLIMIENTO') return 'N0';

  if (accionesVinculadas.length === 0) {
    if (tieneCritica) return 'N0';
    return estadoNorma === 'CUMPLE' ? 'N1' : 'N0';
  }

  const maxEvidencia = accionesVinculadas.reduce<0 | 1 | 2 | 3>(
    (acc, a) => (a.evidencia_nivel_maximo > acc ? a.evidencia_nivel_maximo : acc),
    0
  );

  if (tieneCritica && maxEvidencia > 1) {
    return 'N1';
  }

  if (maxEvidencia === 3) return 'N3';
  if (maxEvidencia === 2) return 'N2';
  if (maxEvidencia === 1) return 'N1';
  return 'N0';
}

function evaluarRespaldo(
  estadoNorma: CadenaCoherencia['estadoNorma'],
  nivel: NivelCoherencia,
  accionesVinculadas: readonly AccionPmeSnapshot[],
  verificadorNorma?: string
): RespaldoCoherencia {
  const tieneVerificador = Boolean(verificadorNorma && verificadorNorma.trim().length > 0);
  const mejorEvidencia = accionesVinculadas.reduce<0 | 1 | 2 | 3>(
    (acc, a) => (a.evidencia_nivel_maximo > acc ? a.evidencia_nivel_maximo : acc),
    0
  );

  if (estadoNorma === 'INCUMPLIMIENTO' || (accionesVinculadas.length === 0 && !tieneVerificador)) {
    return {
      estado: 'SIN_RESPALDO',
      etiqueta: 'Sin respaldo',
      detalle:
        accionesVinculadas.length === 0
          ? 'Sin acción PME ni verificador institucional vinculado.'
          : 'Norma en incumplimiento: requiere medio de verificación oficial.',
    };
  }

  if (
    estadoNorma === 'CUMPLE' &&
    (nivel === 'N2' || nivel === 'N3') &&
    (tieneVerificador || mejorEvidencia >= 2)
  ) {
    return {
      estado: 'CUBIERTO',
      etiqueta: 'Respaldo cubierto',
      detalle: tieneVerificador
        ? verificadorNorma!.trim()
        : accionesVinculadas[0]?.evidencias_resumen ?? 'Evidencia verificable en carpeta SIE/PME.',
    };
  }

  return {
    estado: 'PARCIAL',
    etiqueta: 'Respaldo parcial',
    detalle: tieneVerificador
      ? `${verificadorNorma!.trim()} (en consolidación)`
      : 'Evidencia de trámite inicial; requiere validación de implementación (N2/N3).',
  };
}

export function construirMapaCoherencia(
  contexto: ContextoEvaluacionInstitucional,
  evaluacion: ResultadoEvaluacionInstitucional,
  catalogo: readonly ObligacionNormativa[]
): ResumenMapaCoherencia {
  const normasAplicables = filtrarMatrizNormativa(contexto.perfil, [...catalogo]);
  const mapaCumplimiento = new Map(
    contexto.cumplimiento_normas.map((c) => [c.codigo_norma, c] as const)
  );

  const cadenas: CadenaCoherencia[] = normasAplicables.map((norma) => {
    const registro = mapaCumplimiento.get(norma.codigo);
    const estadoNorma: CadenaCoherencia['estadoNorma'] = registro?.estado ?? 'NO_VERIFICADO';
    const alertasActivas = evaluacion.alertas
      .filter((a) => a.norma_codigo === norma.codigo)
      .map((a) => ({ ...a }));

    const dimensionPme = mapearAmbitoADimensionPme(norma.ambito);
    const accionesVinculadas = seleccionarAccionesParaNorma(
      norma,
      dimensionPme,
      contexto.acciones_pme
    );
    const nivel = calcularNivelCoherencia(estadoNorma, alertasActivas, accionesVinculadas);
    const respaldo = evaluarRespaldo(
      estadoNorma,
      nivel,
      accionesVinculadas,
      registro?.observacion
    );

    const exposicionAlertas = alertasActivas.reduce(
      (max, a) => (a.utm_max > max ? a.utm_max : max),
      0
    );
    const exposicionUtm =
      exposicionAlertas > 0
        ? exposicionAlertas
        : estadoNorma === 'INCUMPLIMIENTO'
          ? norma.utm_max
          : 0;

    const tieneCritica = alertasActivas.some((a) => a.severidad === 'CRITICA');
    const esRoto =
      estadoNorma === 'INCUMPLIMIENTO' ||
      tieneCritica ||
      nivel === 'N0' ||
      accionesVinculadas.length === 0 ||
      respaldo.estado === 'SIN_RESPALDO';

    const esCompleto =
      !esRoto &&
      estadoNorma === 'CUMPLE' &&
      alertasActivas.length === 0 &&
      (nivel === 'N2' || nivel === 'N3') &&
      accionesVinculadas.length > 0 &&
      respaldo.estado === 'CUBIERTO';

    const estadoCadena: EstadoCadenaCoherencia = esRoto
      ? 'ROTO'
      : esCompleto
        ? 'COMPLETO'
        : 'EN_CONSOLIDACION';

    let diagnostico = 'Trazabilidad completa entre norma, acción PME y respaldo verificable.';
    if (estadoCadena === 'ROTO') {
      if (estadoNorma === 'INCUMPLIMIENTO' || tieneCritica) {
        diagnostico = `Eslabón crítico: incumplimiento o alerta SIE activa (${exposicionUtm.toLocaleString('es-CL')} UTM de exposición).`;
      } else if (accionesVinculadas.length === 0) {
        diagnostico = 'Eslabón roto: la norma no tiene una acción PME vinculada en su dimensión.';
      } else {
        diagnostico = 'Eslabón débil (N0): falta medio de verificación oficial que acredite implementación.';
      }
    } else if (estadoCadena === 'EN_CONSOLIDACION') {
      diagnostico =
        nivel === 'N1'
          ? 'En consolidación (N1): respaldos solo de trámite; elevar evidencia a implementación (N2/N3).'
          : 'En consolidación: acción PME vinculada, pendiente cierre normativo o verificación completa.';
    }

    return {
      id: norma.codigo,
      norma: { ...norma },
      estadoNorma,
      alertasActivas,
      dimensionPme,
      nivel,
      accionesVinculadas,
      respaldo,
      estadoCadena,
      diagnostico,
      exposicionUtm,
    };
  });

  const prioridadEstado: Record<EstadoCadenaCoherencia, number> = {
    ROTO: 0,
    EN_CONSOLIDACION: 1,
    COMPLETO: 2,
  };

  cadenas.sort((a, b) => {
    const diffEstado = prioridadEstado[a.estadoCadena] - prioridadEstado[b.estadoCadena];
    if (diffEstado !== 0) return diffEstado;
    if (b.exposicionUtm !== a.exposicionUtm) return b.exposicionUtm - a.exposicionUtm;
    return a.norma.codigo.localeCompare(b.norma.codigo);
  });

  const conteos = {
    total: cadenas.length,
    rotos: cadenas.filter((c) => c.estadoCadena === 'ROTO').length,
    enConsolidacion: cadenas.filter((c) => c.estadoCadena === 'EN_CONSOLIDACION').length,
    completos: cadenas.filter((c) => c.estadoCadena === 'COMPLETO').length,
  };

  return {
    cadenas,
    accionesPme: contexto.acciones_pme.map((a) => ({ ...a })),
    conteos,
  };
}

export function seleccionarCadenaCoherencia(
  mapa: ResumenMapaCoherencia,
  seleccion: SeleccionMapaCoherencia | null
): ResultadoSeleccionMapa {
  if (!seleccion) {
    return {
      haySeleccion: false,
      cadenaIds: new Set<string>(),
      accionIds: new Set<string>(),
      cadenaPrincipal: null,
      accionPrincipal: null,
    };
  }

  if (seleccion.tipo === 'NORMA') {
    const cadena = mapa.cadenas.find((c) => c.id === seleccion.id) ?? null;
    if (!cadena) {
      return {
        haySeleccion: false,
        cadenaIds: new Set<string>(),
        accionIds: new Set<string>(),
        cadenaPrincipal: null,
        accionPrincipal: null,
      };
    }

    return {
      haySeleccion: true,
      cadenaIds: new Set([cadena.id]),
      accionIds: new Set(cadena.accionesVinculadas.map((a) => a.id)),
      cadenaPrincipal: cadena,
      accionPrincipal: cadena.accionesVinculadas[0] ?? null,
    };
  }

  const accion = mapa.accionesPme.find((a) => a.id === seleccion.id) ?? null;
  if (!accion) {
    return {
      haySeleccion: false,
      cadenaIds: new Set<string>(),
      accionIds: new Set<string>(),
      cadenaPrincipal: null,
      accionPrincipal: null,
    };
  }

  const cadenasRelacionadas = mapa.cadenas.filter((c) =>
    c.accionesVinculadas.some((a) => a.id === accion.id)
  );

  return {
    haySeleccion: true,
    cadenaIds: new Set(cadenasRelacionadas.map((c) => c.id)),
    accionIds: new Set([accion.id]),
    cadenaPrincipal: cadenasRelacionadas[0] ?? null,
    accionPrincipal: accion,
  };
}

export function construirIndicePaletaComandos(
  contexto: ContextoEvaluacionInstitucional,
  catalogo: readonly ObligacionNormativa[],
  accionesRapidas: readonly ItemComandoPaleta[]
): ItemComandoPaleta[] {
  const normasAplicables = filtrarMatrizNormativa(contexto.perfil, [...catalogo]);

  const itemsNormas: ItemComandoPaleta[] = normasAplicables.map((norma) => ({
    id: `norma:${norma.codigo}`,
    categoria: 'NORMA',
    titulo: `${norma.codigo} · ${norma.titulo}`,
    subtitulo: norma.cuerpo_legal,
    badge: norma.severidad_sie === 'GRAVE' ? 'Grave SIE' : norma.severidad_sie === 'MENOS_GRAVE' ? 'Menos Grave' : 'Leve',
    keywords: [
      norma.codigo,
      norma.titulo,
      norma.cuerpo_legal,
      norma.ambito,
      norma.cargo_responsable,
      norma.criterio_fiscalizacion_sie,
    ],
    referenciaId: norma.codigo,
  }));

  const itemsPme: ItemComandoPaleta[] = contexto.acciones_pme.map((accion) => ({
    id: `pme:${accion.id}`,
    categoria: 'ACCION_PME',
    titulo: `${accion.codigo_accion} · ${accion.nombre}`,
    subtitulo: `${accion.subdimension} · Avance ${accion.avance_pedagogico_pct}% · N${accion.evidencia_nivel_maximo}`,
    badge: `N${accion.evidencia_nivel_maximo}`,
    keywords: [
      accion.codigo_accion,
      accion.nombre,
      accion.dimension,
      accion.subdimension,
      accion.fuente_financiamiento,
      accion.cargo_responsable,
      accion.evidencias_resumen ?? '',
    ],
    referenciaId: accion.id,
  }));

  return [
    ...itemsNormas,
    ...itemsPme,
    ...accionesRapidas.map((a) => ({ ...a, keywords: [...a.keywords] })),
  ];
}

export function buscarEnPaletaComandos(
  items: readonly ItemComandoPaleta[],
  consulta: string,
  limitePorCategoria = 6
): ItemComandoPaleta[] {
  const q = normalizarTextoBusqueda(consulta);
  const categorias: CategoriaComandoPaleta[] = ['NORMA', 'ACCION_PME', 'ACCION_RAPIDA'];

  if (!q) {
    return categorias.flatMap((cat) =>
      items.filter((i) => i.categoria === cat).slice(0, limitePorCategoria)
    );
  }

  const tokens = q.split(' ').filter(Boolean);

  const scored = items
    .map((item) => {
      const tituloNorm = normalizarTextoBusqueda(item.titulo);
      const subNorm = normalizarTextoBusqueda(item.subtitulo);
      const refNorm = normalizarTextoBusqueda(item.referenciaId);
      const corpus = normalizarTextoBusqueda(
        [item.titulo, item.subtitulo, item.badge ?? '', ...item.keywords].join(' ')
      );

      const coincideTodos = tokens.every((tok) => corpus.includes(tok));
      if (!coincideTodos) return null;

      let score = 1;
      if (refNorm === q || tituloNorm.startsWith(q)) score += 100;
      else if (tituloNorm.includes(q)) score += 60;
      else if (subNorm.includes(q)) score += 35;
      else score += 15;

      return { item, score };
    })
    .filter((entry): entry is { item: ItemComandoPaleta; score: number } => entry !== null);

  return categorias.flatMap((cat) =>
    scored
      .filter((entry) => entry.item.categoria === cat)
      .sort((a, b) => b.score - a.score)
      .slice(0, limitePorCategoria)
      .map((entry) => entry.item)
  );
}
