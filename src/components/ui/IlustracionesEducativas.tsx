import { useState } from 'react';

/**
 * Ilustración editorial abstracta de comunidad escolar y ondas de Radar Inclusivo.
 * Usa exclusivamente CSS custom properties (compatible con Claro/Oscuro y CSP estricta).
 */
export function IlustracionComunidadEscolar({ className = 'h-20 w-28' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 140 100"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {/* Ondas concéntricas del radar inclusivo */}
      <circle cx="72" cy="52" r="42" stroke="var(--accent-primary)" strokeOpacity="0.14" strokeWidth="1.5" strokeDasharray="4 4" />
      <circle cx="72" cy="52" r="28" stroke="var(--accent-teal)" strokeOpacity="0.24" strokeWidth="1.5" />
      <circle cx="72" cy="52" r="14" fill="var(--accent-teal-soft)" stroke="var(--accent-teal)" strokeWidth="1.5" />

      {/* Silueta editorial de escuela / pórtico */}
      <path
        d="M46 74V46L72 30L98 46V74H46Z"
        fill="var(--bg-surface)"
        fillOpacity="0.9"
        stroke="var(--accent-primary)"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M64 74V58H80V74" stroke="var(--accent-teal)" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="72" cy="44" r="4" fill="var(--accent-warm)" />

      {/* Nodos de comunidad diversa (estudiantes / docentes / familias) */}
      <circle cx="24" cy="36" r="6" fill="var(--accent-soft)" stroke="var(--accent-primary)" strokeWidth="1.6" />
      <circle cx="118" cy="30" r="5" fill="var(--accent-warm-soft)" stroke="var(--accent-warm)" strokeWidth="1.6" />
      <circle cx="116" cy="70" r="6" fill="var(--accent-teal-soft)" stroke="var(--accent-teal)" strokeWidth="1.6" />
      <line x1="30" y1="38" x2="46" y2="46" stroke="var(--accent-primary)" strokeOpacity="0.35" strokeWidth="1.4" strokeDasharray="3 3" />
      <line x1="113" y1="33" x2="98" y2="45" stroke="var(--accent-warm)" strokeOpacity="0.45" strokeWidth="1.4" strokeDasharray="3 3" />
      <line x1="110" y1="68" x2="98" y2="62" stroke="var(--accent-teal)" strokeOpacity="0.45" strokeWidth="1.4" strokeDasharray="3 3" />
    </svg>
  );
}

/**
 * Anillo / Gauge interactivo de Cumplimiento SIE con arco animado y desglose al foco/hover.
 */
export function GaugeCumplimientoSIE({
  porcentaje,
  cumplidas,
  aplicables,
}: {
  porcentaje: number;
  cumplidas: number;
  aplicables: number;
}) {
  const [activo, setActivo] = useState(false);
  const clamped = Math.max(0, Math.min(100, porcentaje));
  const r = 34;
  const circumference = 2 * Math.PI * r;
  const dashOffset = circumference - (clamped / 100) * circumference;

  const strokeColor =
    clamped >= 80
      ? 'var(--status-ok)'
      : clamped >= 55
        ? 'var(--status-warn)'
        : 'var(--status-critical)';

  const pendientes = Math.max(0, aplicables - cumplidas);

  return (
    <div
      tabIndex={0}
      role="group"
      aria-label={`Cumplimiento normativo SIE: ${clamped}%, ${cumplidas} de ${aplicables} obligaciones cumplidas`}
      onMouseEnter={() => setActivo(true)}
      onMouseLeave={() => setActivo(false)}
      onFocus={() => setActivo(true)}
      onBlur={() => setActivo(false)}
      className="relative inline-flex items-center gap-3 rounded-xl outline-none"
    >
      <svg viewBox="0 0 88 88" className="h-20 w-20 shrink-0 -rotate-90" aria-hidden="true">
        <circle
          cx="44"
          cy="44"
          r={r}
          fill="none"
          stroke="var(--border-subtle)"
          strokeWidth="8"
        />
        <circle
          cx="44"
          cy="44"
          r={r}
          fill="none"
          stroke={strokeColor}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-[stroke-dashoffset] duration-500 ease-out"
        />
      </svg>
      <div className="pointer-events-none absolute left-0 top-0 flex h-20 w-20 items-center justify-center">
        <span className="radar-kpi-value text-base font-bold text-[var(--text-primary)]">
          {clamped}%
        </span>
      </div>
      <div className="text-xs">
        <div className="font-semibold text-[var(--text-primary)]">
          {cumplidas} / {aplicables} normas
        </div>
        <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
          {pendientes === 0
            ? 'Matriz SIE al día'
            : `${pendientes} por subsanar o acreditar`}
        </div>
        {activo && (
          <div className="mt-1 inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)] shadow-xs">
            SIE Chile · Base {aplicables} oblig.
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Barra segmentada interactiva de distribución de niveles de evidencia PME (N0–N3).
 */
export function DistribucionNivelesN0N3({
  conteos,
}: {
  conteos: Record<0 | 1 | 2 | 3, number>;
}) {
  const [hoverNivel, setHoverNivel] = useState<0 | 1 | 2 | 3 | null>(null);
  const total = conteos[0] + conteos[1] + conteos[2] + conteos[3];

  const segmentos: Array<{
    nivel: 3 | 2 | 1 | 0;
    etiqueta: string;
    factor: string;
    color: string;
    desc: string;
  }> = [
    {
      nivel: 3,
      etiqueta: 'N3 Impacto',
      factor: '×1.00',
      color: 'var(--accent-teal)',
      desc: 'Evidencia de impacto en aprendizajes (DIA/SIMCE)',
    },
    {
      nivel: 2,
      etiqueta: 'N2 Implementación',
      factor: '×0.85',
      color: 'var(--accent-primary)',
      desc: 'Pautas de observación de aula o actas de ejecución',
    },
    {
      nivel: 1,
      etiqueta: 'N1 Papel/Trámite',
      factor: '×0.55',
      color: 'var(--accent-warm)',
      desc: 'Solo documento formal, lista o boleta sin seguimiento',
    },
    {
      nivel: 0,
      etiqueta: 'N0 Sin Evidencia',
      factor: '×0.25',
      color: 'var(--status-critical)',
      desc: 'Acción declarada sin medio de verificación adjunto',
    },
  ];

  const activoInfo = segmentos.find((s) => s.nivel === hoverNivel) ?? null;

  return (
    <div className="space-y-2.5">
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
        {segmentos.map((seg) => {
          const count = conteos[seg.nivel];
          const pct = total > 0 ? (count / total) * 100 : 0;
          if (pct === 0) return null;
          return (
            <button
              key={seg.nivel}
              type="button"
              onMouseEnter={() => setHoverNivel(seg.nivel)}
              onMouseLeave={() => setHoverNivel(null)}
              onFocus={() => setHoverNivel(seg.nivel)}
              onBlur={() => setHoverNivel(null)}
              aria-label={`${seg.etiqueta}: ${count} acciones (${Math.round(pct)}%)`}
              className="h-full transition-opacity duration-150 hover:opacity-85"
              style={{ width: `${pct}%`, backgroundColor: seg.color }}
            />
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        {segmentos.map((seg) => (
          <button
            key={seg.nivel}
            type="button"
            onMouseEnter={() => setHoverNivel(seg.nivel)}
            onMouseLeave={() => setHoverNivel(null)}
            onFocus={() => setHoverNivel(seg.nivel)}
            onBlur={() => setHoverNivel(null)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 tabular-nums transition ${
              hoverNivel === seg.nivel
                ? 'border-[var(--accent-border)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: seg.color }}
            />
            <span className="font-medium">{seg.etiqueta}</span>
            <strong className="font-mono text-[var(--text-primary)]">{conteos[seg.nivel]}</strong>
          </button>
        ))}
      </div>

      {activoInfo && (
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-[11px] text-[var(--text-secondary)]">
          <strong className="text-[var(--text-primary)]">
            {activoInfo.etiqueta} ({activoInfo.factor}):
          </strong>{' '}
          {activoInfo.desc}
        </div>
      )}
    </div>
  );
}

/**
 * Ilustración editorial para estado vacío "Sin evidencias cargadas aún" (carpeta + escudo).
 */
export function IlustracionCarpetaEscudo({ className = 'h-16 w-16' }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <rect
        x="10"
        y="22"
        width="48"
        height="38"
        rx="7"
        fill="var(--accent-soft)"
        stroke="var(--accent-primary)"
        strokeWidth="2"
      />
      <path
        d="M10 28C10 24.686 12.686 22 16 22H28L33 28H52C55.314 28 58 30.686 58 34V53C58 56.314 55.314 59 52 59H16C12.686 59 10 56.314 10 53V28Z"
        fill="var(--bg-surface)"
        stroke="var(--accent-primary)"
        strokeWidth="2"
      />
      <path
        d="M56 36L69 41V51C69 59 63.5 64.5 56 67C48.5 64.5 43 59 43 51V41L56 36Z"
        fill="var(--accent-teal-soft)"
        stroke="var(--accent-teal)"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M51 51.5L54.5 55L61.5 47.5"
        stroke="var(--accent-teal)"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Ilustración editorial para estado vacío positivo "Sin brechas críticas" (escuela en equilibrio).
 */
export function IlustracionEscuelaEquilibrio({ className = 'h-16 w-16' }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <circle cx="40" cy="40" r="32" fill="var(--accent-teal-soft)" />
      <path
        d="M22 56V36L40 24L58 36V56H22Z"
        fill="var(--bg-surface)"
        stroke="var(--accent-primary)"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M35 56V45H45V56" stroke="var(--accent-teal)" strokeWidth="2" />
      <circle cx="57" cy="24" r="9" fill="var(--status-ok-bg)" stroke="var(--status-ok)" strokeWidth="2" />
      <path
        d="M53.5 24L56 26.5L61 21.5"
        stroke="var(--status-ok)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Cabecera visual limpia para ModalAccesoDirectivo (escudo + radar).
 */
export function IlustracionAccesoDirectivo({ className = 'h-11 w-11' }: { className?: string }) {
  return (
    <svg viewBox="0 0 56 56" fill="none" className={className} aria-hidden="true">
      <rect width="56" height="56" rx="14" fill="var(--accent-soft)" />
      <path
        d="M28 11L42 16.5V27.5C42 36.2 36 42.2 28 45C20 42.2 14 36.2 14 27.5V16.5L28 11Z"
        fill="var(--bg-surface)"
        stroke="var(--accent-primary)"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle cx="28" cy="27" r="6" fill="var(--accent-teal-soft)" stroke="var(--accent-teal)" strokeWidth="1.8" />
      <circle cx="28" cy="27" r="2.2" fill="var(--accent-teal)" />
    </svg>
  );
}
