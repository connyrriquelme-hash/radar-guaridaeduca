import type {
  CargoResponsable,
  Dependencia,
  NivelImplementacionMineduc,
  SeveridadSie,
} from '../shared/contracts/radar-v2-contracts';

export function formatClp(monto: number): string {
  return new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency: 'CLP',
    maximumFractionDigits: 0,
  }).format(monto);
}

export const MESES_ESCOLARES: { valor: number; etiqueta: string; hito: string }[] = [
  { valor: 3, etiqueta: 'Marzo', hito: 'Inicio / RICE / Matrícula' },
  { valor: 4, etiqueta: 'Abril', hito: 'Planes Normativos / FUDEI' },
  { valor: 5, etiqueta: 'Mayo', hito: 'Constitución Consejo Escolar' },
  { valor: 6, etiqueta: 'Junio', hito: 'Cierre 1° Semestre / Ley 21.801' },
  { valor: 7, etiqueta: 'Julio', hito: 'Monitoreo Intermedio PME' },
  { valor: 8, etiqueta: 'Agosto', hito: 'DIA Intermedio / Revisión SEP' },
  { valor: 9, etiqueta: 'Septiembre', hito: 'Corte Trimestre 3 / SIE' },
  { valor: 10, etiqueta: 'Octubre', hito: 'Alerta Subejecución SEP/PIE' },
  { valor: 11, etiqueta: 'Noviembre', hito: 'Cierre Anual / 4° Consejo' },
  { valor: 12, etiqueta: 'Diciembre', hito: 'Evaluación Concreción Anual' },
];

export const CARGO_LABELS: Record<CargoResponsable, string> = {
  DIRECCION: 'Dirección',
  UTP: 'UTP',
  INSPECTORIA: 'Inspectoría',
  CONVIVENCIA: 'Convivencia',
  PIE: 'PIE',
  FINANZAS: 'Finanzas',
};

export const DEPENDENCIA_LABELS: Record<Dependencia, string> = {
  MUNICIPAL_SLEP: 'Municipal / SLEP',
  PARTICULAR_SUBVENCIONADO: 'Particular Subvencionado',
  PARTICULAR_PAGADO: 'Particular Pagado',
  ADM_DELEGADA: 'Adm. Delegada (DL 3166)',
};

export const NIVEL_MINEDUC_LABELS: Record<
  NivelImplementacionMineduc,
  { etiqueta: string; rango: string; clase: string }
> = {
  NO_IMPLEMENTADA: {
    etiqueta: 'No Implementada',
    rango: '0%',
    clase:
      'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/35',
  },
  IMPLEMENTACION_INICIAL: {
    etiqueta: 'Inicial',
    rango: '1–25%',
    clase:
      'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/35',
  },
  IMPLEMENTACION_INTERMEDIA: {
    etiqueta: 'Intermedia',
    rango: '26–50%',
    clase:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/35',
  },
  IMPLEMENTACION_AVANZADA: {
    etiqueta: 'Avanzada',
    rango: '51–75%',
    clase:
      'bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-500/15 dark:text-purple-200 dark:border-[#b57edc]/40',
  },
  IMPLEMENTACION_COMPLETA: {
    etiqueta: 'Completa',
    rango: '76–100%',
    clase:
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/35',
  },
};

export const SEVERIDAD_SIE_STYLES: Record<SeveridadSie, { label: string; clase: string }> = {
  GRAVE: {
    label: 'Grave (501–1000 UTM)',
    clase:
      'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/35',
  },
  MENOS_GRAVE: {
    label: 'Menos Grave (51–500 UTM)',
    clase:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/35',
  },
  LEVE: {
    label: 'Leve (1–50 UTM)',
    clase:
      'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/35',
  },
};
