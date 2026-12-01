import { CalendarClock, CheckCircle2, Clock3, Sparkles } from 'lucide-react';

interface HitoMesLegal {
  mes: number;
  mesCorto: string;
  mesLargo: string;
  resumen: string;
  vencimientos: string[];
  normasClave: string[];
}

const HITOS_ANIO_ESCOLAR_CL: HitoMesLegal[] = [
  {
    mes: 3,
    mesCorto: 'Mar',
    mesLargo: 'Marzo',
    resumen: 'RICE/PGCE en matrícula y FUDEI',
    vencimientos: [
      'Entrega comprobable de RICE y PGCE al apoderado en matrícula (Ley 21.809).',
      'Actualización y validación de evaluaciones diagnósticas FUDEI PIE (D.170).',
      'Publicación anual de RICE (Circ. 482/860) y Reglamento D.67.',
    ],
    normasClave: ['LEY-21809-ENTREGA-MATR', 'DEC-170-PIE-FUDEI', 'SIE-CIRC-482'],
  },
  {
    mes: 4,
    mesCorto: 'Abr',
    mesLargo: 'Abril',
    resumen: 'Rendición SIE y 1ª Consejo',
    vencimientos: [
      'Cierre de Rendición de Cuentas SIE de subvenciones (SEP/PIE/General).',
      '1ª Sesión ordinaria y constitución del Consejo Escolar (Decreto 24).',
      'Aprobación e integración de los 6 Planes por Normativa y Cuenta Pública.',
    ],
    normasClave: ['FIN-REND-SIE-SEP', 'GOB-CONSEJO-ESC', 'GOB-CUENTA-PUB'],
  },
  {
    mes: 5,
    mesCorto: 'May',
    mesLargo: 'Mayo',
    resumen: 'Monitoreo T1 PME y PISE',
    vencimientos: [
      'Monitoreo 1er trimestre PME y verificación de hitos en plataforma.',
      'Plazo límite constitución Consejo Escolar (primeros 3 meses, D.24).',
      'Simulacro de evacuación semestral PISE con acta de evaluación.',
    ],
    normasClave: ['GOB-CONSEJO-ESC', 'PLAN-PISE', 'FIN-SIGE-ASIST'],
  },
  {
    mes: 6,
    mesCorto: 'Jun',
    mesLargo: 'Junio',
    resumen: '2ª Consejo y Ley 21.801',
    vencimientos: [
      '2ª Sesión ordinaria del Consejo Escolar con revisión de convivencia.',
      'Plazo de adecuación RICE para "Modo Aula" y sus 5 excepciones (Ley 21.801).',
      'Revisión de relojes de investigación Ley 21.809 (tope 2 meses).',
    ],
    normasClave: ['LEY-21801-MODO-AULA', 'LEY-21809-DEBIDO-PROC', 'GOB-CONSEJO-ESC'],
  },
  {
    mes: 7,
    mesCorto: 'Jul',
    mesLargo: 'Julio',
    resumen: 'Balance 1er Semestre PME',
    vencimientos: [
      'Corte semestral de ejecución física vs. financiera PME.',
      'Auditoría de evidencias Nivel 2/3 para evitar verificadores de papel.',
      'Control de proporción 65/35 docente y certificados de inhabilidad.',
    ],
    normasClave: ['LAB-65-35-INHABIL', 'DEC-67-EVALUACION'],
  },
  {
    mes: 8,
    mesCorto: 'Ago',
    mesLargo: 'Agosto',
    resumen: 'DIA Intermedio y control SEP',
    vencimientos: [
      'Aplicación y análisis de Evaluación Intermedia DIA por UTP.',
      'Control de ejecución presupuestaria SEP/PIE (alerta temprana < 55%).',
      'Verificación de cupos PIE (máx. 2 NEEP / 5 NEET por curso, D.170).',
    ],
    normasClave: ['FIN-REND-SIE-SEP', 'DEC-170-PIE-FUDEI'],
  },
  {
    mes: 9,
    mesCorto: 'Sep',
    mesLargo: 'Septiembre',
    resumen: '3ª Consejo y corte T3',
    vencimientos: [
      '3ª Sesión ordinaria del Consejo Escolar con avance de metas PME y PGCE.',
      'Corte Trimestre 3 de indicadores de asistencia SIGE y retención.',
      'Revisión de contratos ATE y declaraciones de no persona relacionada (Ley 20.845).',
    ],
    normasClave: ['GOB-CONSEJO-ESC', 'FIN-SIGE-ASIST', 'FIN-REND-SIE-SEP'],
  },
  {
    mes: 10,
    mesCorto: 'Oct',
    mesLargo: 'Octubre',
    resumen: 'Subejecución SEP y FUDEI',
    vencimientos: [
      'Control crítico de subejecución SEP/PIE antes del cierre presupuestario.',
      'Preparación de reevaluaciones FUDEI y continuidad PIE para año siguiente.',
      'Comités de acompañamiento D.67 para estudiantes en riesgo de repitencia.',
    ],
    normasClave: ['FIN-REND-SIE-SEP', 'DEC-67-EVALUACION', 'DEC-170-PIE-FUDEI'],
  },
  {
    mes: 11,
    mesCorto: 'Nov',
    mesLargo: 'Noviembre',
    resumen: '4ª Consejo y evidencias N2/N3',
    vencimientos: [
      '4ª Sesión obligatoria de cierre del Consejo Escolar (mínimo legal D.24).',
      'Cierre de recopilación de evidencias de implementación/impacto (N2/N3).',
      'Adecuación de gobernanza de datos personales (Ley 21.719).',
    ],
    normasClave: ['GOB-CONSEJO-ESC', 'DAT-LEY-21719', 'PLAN-PGCE'],
  },
  {
    mes: 12,
    mesCorto: 'Dic',
    mesLargo: 'Diciembre',
    resumen: 'Cierre PME y Cuenta Pública',
    vencimientos: [
      'Evaluación de Concreción Anual PME y decisiones de continuidad MINEDUC.',
      'Borrador oficial de Cuenta Pública Anual de Gestión Educativa y Financiera.',
      'Cierre de libro de clases, asistencia final SIGE y proyección presupuestaria 2027.',
    ],
    normasClave: ['GOB-CUENTA-PUB', 'FIN-SIGE-ASIST', 'FIN-REND-SIE-SEP'],
  },
];

interface TimelineRelojesLegalesProps {
  mesEscolar: number;
  onSeleccionarMes: (mes: number) => void;
  onAbrirNorma?: (codigoNorma: string) => void;
}

export function TimelineRelojesLegales({
  mesEscolar,
  onSeleccionarMes,
  onAbrirNorma,
}: TimelineRelojesLegalesProps) {
  const hitoActivo =
    HITOS_ANIO_ESCOLAR_CL.find((h) => h.mes === mesEscolar) ?? HITOS_ANIO_ESCOLAR_CL[6];

  return (
    <div className="radar-card rounded-xl border border-[var(--border-subtle)] p-5 transition-colors duration-200 print:hidden">
      <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <CalendarClock className="h-5 w-5 text-[var(--accent)]" />
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Línea de Tiempo de Hitos y Relojes Legales (Año Escolar 2026)
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Haz clic en cualquier mes para sincronizar el simulador y revisar los vencimientos normativos del período
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-emerald-500" /> Transcurrido
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[var(--accent)]" /> Mes activo
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[var(--border-strong)]" /> Próximo
          </span>
        </div>
      </div>

      {/* Carril horizontal con scroll suave en pantallas estrechas */}
      <div className="overflow-x-auto pb-2">
        <div className="relative flex min-w-[760px] items-start justify-between gap-2 px-2 pt-2">
          {/* Línea conectora horizontal */}
          <div
            className="pointer-events-none absolute left-6 right-6 top-[22px] h-0.5 bg-[var(--border-subtle)]"
            aria-hidden="true"
          />

          {HITOS_ANIO_ESCOLAR_CL.map((hito) => {
            const esActivo = hito.mes === mesEscolar;
            const esPasado = hito.mes < mesEscolar;

            return (
              <button
                key={hito.mes}
                type="button"
                onClick={() => onSeleccionarMes(hito.mes)}
                className="group relative z-10 flex w-[72px] shrink-0 flex-col items-center text-center focus:outline-none"
              >
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-full border text-[11px] font-bold transition-all duration-200 ${
                    esActivo
                      ? 'scale-110 border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-on)] shadow-md'
                      : esPasado
                        ? 'border-emerald-500/50 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                        : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] group-hover:border-[var(--accent)] group-hover:text-[var(--text-primary)]'
                  }`}
                >
                  {esPasado ? <CheckCircle2 className="h-3.5 w-3.5" /> : hito.mes}
                </span>
                <span
                  className={`mt-1.5 text-[11px] font-semibold ${
                    esActivo
                      ? 'text-[var(--accent-text)]'
                      : esPasado
                        ? 'text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {hito.mesCorto}
                </span>
                <span className="mt-0.5 line-clamp-2 text-[10px] leading-tight text-[var(--text-secondary)]">
                  {hito.resumen}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tarjeta de detalle del mes seleccionado */}
      <div className="radar-surface-2 mt-3 rounded-xl border border-[var(--border-subtle)] p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Clock3 className="h-4 w-4 text-[var(--accent)]" />
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              Vencimientos y Focos Legales — {hitoActivo.mesLargo} (Mes {hitoActivo.mes})
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {hitoActivo.normasClave.map((cod) => (
              <button
                key={cod}
                type="button"
                onClick={() => onAbrirNorma?.(cod)}
                className="inline-flex items-center gap-1 rounded border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent-text)] transition hover:opacity-85"
                title="Abrir ficha legal"
              >
                <Sparkles className="h-2.5 w-2.5" />
                {cod}
              </button>
            ))}
          </div>
        </div>
        <ul className="mt-2.5 space-y-1.5 text-xs text-[var(--text-secondary)]">
          {hitoActivo.vencimientos.map((v, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]" />
              <span>{v}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
