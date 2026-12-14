import { useEffect } from 'react';
import { ArrowRight, BookOpen, CalendarClock, Scale, ShieldAlert, UserCheck, X } from 'lucide-react';
import type { ObligacionNormativa } from '../shared/contracts/radar-v2-contracts';
import { UTM_REFERENCIA_CL_2026 } from '../shared/data/demo-establecimientos';
import { CARGO_LABELS, SEVERIDAD_SIE_STYLES, formatClp } from './formatters';
import { EvidenciasDocumentales } from './EvidenciasDocumentales';
import type { NotificarFn } from './ToastContainer';

export function buscarNormaPorReferencia(
  texto: string | null | undefined,
  catalogo: ObligacionNormativa[]
): ObligacionNormativa | null {
  if (!texto || texto.trim() === '') return null;
  const raw = texto.trim();
  const upper = raw.toUpperCase();

  // 1. Coincidencia exacta por código
  const exacta = catalogo.find((n) => n.codigo.toUpperCase() === upper);
  if (exacta) return exacta;

  // 2. Emparejamiento inteligente por citas legales chilenas
  const lower = raw.toLowerCase();
  const reglas: Array<[RegExp, string]> = [
    [/21\.?801|modo\s*aula|celular/i, 'LEY-21801-MODO-AULA'],
    [/21\.?809.*(coord|exclusiv)/i, 'LEY-21809-COORD-EXCL'],
    [/21\.?809.*(matr|entrega)/i, 'LEY-21809-ENTREGA-MATR'],
    [/21\.?809|debido\s*proceso|suspensi[oó]n\s*cautelar/i, 'LEY-21809-DEBIDO-PROC'],
    [/586|\bdec\b|desregulaci/i, 'SIE-CIRC-586-DEC'],
    [/\b482\b|781/i, 'SIE-CIRC-482'],
    [/\b860\b|782|parvularia/i, 'SIE-CIRC-860'],
    [/7\s*protocolos|protocolos\s*obligatorios/i, 'SIE-PROT-7-OBL'],
    [/decreto\s*67|d\.?\s*67|evaluaci[oó]n|eximici[oó]n/i, 'DEC-67-EVALUACION'],
    [/decreto\s*83|d\.?\s*83|\bdua\b|paci/i, 'DEC-83-DUA'],
    [/decreto\s*170|d\.?\s*170|fudei|\bpie\b/i, 'DEC-170-PIE-FUDEI'],
    [/decreto\s*373|d\.?\s*373|transici[oó]n/i, 'DEC-373-TRANSICION'],
    [/\bpgce\b|plan\s*de\s*gesti[oó]n\s*de\s*(la\s*)?convivencia/i, 'PLAN-PGCE'],
    [/\bpise\b|seguridad\s*escolar/i, 'PLAN-PISE'],
    [/20\.?911|formaci[oó]n\s*ciudadana/i, 'PLAN-FORM-CIUD'],
    [/plan.*inclusi[oó]n/i, 'PLAN-INCLUSION'],
    [/20\.?418|sexualidad/i, 'PLAN-SEX-AFECT'],
    [/plfdpd|20\.?903.*plan/i, 'PLAN-PLFDPD'],
    [/d\.?\s*24|decreto\s*24|consejo\s*escolar/i, 'GOB-CONSEJO-ESC'],
    [/cuenta\s*p[uú]blica/i, 'GOB-CUENTA-PUB'],
    [/\bsige\b|asistencia/i, 'FIN-SIGE-ASIST'],
    [/rendici[oó]n\s*sie|20\.?248|\bsep\b|20\.?845/i, 'FIN-REND-SIE-SEP'],
    [/mercado\s*p[uú]blico|19\.?886|21\.?634/i, 'FIN-MERCADO-PUB'],
    [/karin|21\.?643|riohs/i, 'LAB-LEY-KARIN'],
    [/21\.?719|datos\s*personales/i, 'DAT-LEY-21719'],
    [/65\/35|inhabilidad|20\.?594/i, 'LAB-65-35-INHABIL'],
  ];

  for (const [regex, codigo] of reglas) {
    if (regex.test(lower)) {
      const match = catalogo.find((n) => n.codigo === codigo);
      if (match) return match;
    }
  }

  // 3. Fallback por subcadena en código, título o cuerpo legal
  return (
    catalogo.find(
      (n) =>
        n.codigo.toLowerCase().includes(lower) ||
        n.titulo.toLowerCase().includes(lower) ||
        n.cuerpo_legal.toLowerCase().includes(lower)
    ) ?? null
  );
}

interface DrawerNormaLegalProps {
  norma: ObligacionNormativa | null;
  establecimientoId: string;
  autenticado: boolean;
  onCerrar: () => void;
  onVerEnMatriz: (codigoNorma: string) => void;
  onNotificar?: NotificarFn;
}

export function DrawerNormaLegal({
  norma,
  establecimientoId,
  autenticado,
  onCerrar,
  onVerEnMatriz,
  onNotificar,
}: DrawerNormaLegalProps) {
  useEffect(() => {
    if (!norma) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [norma, onCerrar]);

  if (!norma) return null;

  const sevStyle = SEVERIDAD_SIE_STYLES[norma.severidad_sie];

  return (
    <div
      className="radar-animate-backdrop fixed inset-0 z-50 flex justify-end bg-slate-950/55 backdrop-blur-xs print:hidden"
      onClick={onCerrar}
      role="dialog"
      aria-modal="true"
      aria-label={`Ficha legal ${norma.codigo}`}
    >
      <div
        className="radar-card-elevated radar-animate-drawer-right flex h-full w-full max-w-md flex-col rounded-none border-l border-[var(--border-strong)] transition-colors duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Encabezado */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div>
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-[var(--accent)]" />
              <span className="font-mono text-xs font-bold text-[var(--accent-text)]">
                {norma.codigo}
              </span>
            </div>
            <h3 className="mt-1 text-base font-semibold leading-snug text-[var(--text-primary)]">
              {norma.titulo}
            </h3>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">{norma.cuerpo_legal}</p>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)] hover:text-[var(--text-primary)]"
            aria-label="Cerrar ficha legal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Cuerpo */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
          {/* Severidad y Exposición UTM / CLP */}
          <div className="radar-surface-2 rounded-xl border border-[var(--border-subtle)] p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-secondary)]">
                <ShieldAlert className="h-4 w-4 text-red-600 dark:text-red-400" />
                Severidad SIE (Art. 73 Ley 20.529)
              </span>
              <span className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${sevStyle.clase}`}>
                {sevStyle.label}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 border-t border-[var(--border-subtle)] pt-3">
              <div>
                <div className="text-[11px] text-[var(--text-secondary)]">Rango Multa UTM</div>
                <div className="mt-0.5 font-mono text-sm font-bold text-red-700 dark:text-red-300">
                  {norma.utm_min} – {norma.utm_max} UTM
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[var(--text-secondary)]">Techo Estimado CLP</div>
                <div className="mt-0.5 font-mono text-sm font-bold text-[var(--text-primary)]">
                  {formatClp(norma.utm_max * UTM_REFERENCIA_CL_2026)}
                </div>
              </div>
            </div>
          </div>

          {/* Cargo Responsable y Periodicidad */}
          <div className="grid grid-cols-2 gap-3">
            <div className="radar-surface-2 rounded-xl border border-[var(--border-subtle)] p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                <UserCheck className="h-3.5 w-3.5 text-[var(--accent)]" />
                Cargo Responsable
              </div>
              <div className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                {CARGO_LABELS[norma.cargo_responsable]}
              </div>
            </div>

            <div className="radar-surface-2 rounded-xl border border-[var(--border-subtle)] p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                <CalendarClock className="h-3.5 w-3.5 text-[var(--accent)]" />
                Periodicidad
              </div>
              <div className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                {norma.periodicidad.replace('_', ' ')}
              </div>
              {norma.fecha_plazo_adecuacion && (
                <div className="mt-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                  Plazo ref.: {norma.fecha_plazo_adecuacion}
                </div>
              )}
            </div>
          </div>

          {/* Criterio Completo de Fiscalización SIE */}
          <div className="radar-surface-2 rounded-xl border border-[var(--border-subtle)] p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
              <Scale className="h-4 w-4 text-[var(--accent)]" />
              Criterio de Fiscalización SIE
            </div>
            <p className="mt-2 leading-relaxed text-[var(--text-secondary)]">
              {norma.criterio_fiscalizacion_sie}
            </p>
          </div>

          {/* Medios de Verificación / Respaldos SIE en R2 */}
          <EvidenciasDocumentales
            establecimientoId={establecimientoId}
            entidadTipo="NORMA"
            entidadId={norma.codigo}
            autenticado={autenticado}
            tituloSeccion="Medios de Verificación / Respaldos SIE"
            onNotificar={onNotificar}
          />
        </div>

        {/* Pie con navegación a Matriz */}
        <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] px-5 py-4">
          <button
            type="button"
            onClick={onCerrar}
            className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-2)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            Cerrar
          </button>
          <button
            type="button"
            onClick={() => onVerEnMatriz(norma.codigo)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-on)] transition hover:bg-[var(--accent-hover)]"
          >
            Ver en Matriz Normativa SIE
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
