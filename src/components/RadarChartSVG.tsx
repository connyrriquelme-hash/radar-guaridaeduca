import { useState } from 'react';

export interface RadarEjeDatum {
  etiqueta: string;
  etiquetaCorta: string;
  declaradoPct: number;
  concrecionRealPct: number;
}

interface RadarChartSVGProps {
  datos: RadarEjeDatum[];
}

export function RadarChartSVG({ datos }: RadarChartSVGProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const size = 280;
  const cx = size / 2;
  const cy = size / 2;
  const radioMax = 92;
  const anillos = [25, 50, 75, 100];

  const getPunto = (idx: number, valorPct: number) => {
    const angulo = (Math.PI * 2 * idx) / datos.length - Math.PI / 2;
    const r = (Math.max(0, Math.min(100, valorPct)) / 100) * radioMax;
    return {
      x: cx + r * Math.cos(angulo),
      y: cy + r * Math.sin(angulo),
    };
  };

  const puntosDeclarado = datos
    .map((d, i) => {
      const p = getPunto(i, d.declaradoPct);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  const puntosReal = datos
    .map((d, i) => {
      const p = getPunto(i, d.concrecionRealPct);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  const activo = hoverIdx !== null ? datos[hoverIdx] : null;

  return (
    <div className="flex flex-col items-center">
      <div className="relative w-full max-w-[290px]">
        <svg
          viewBox={`0 0 ${size} ${size}`}
          className="h-auto w-full select-none overflow-visible"
          role="img"
          aria-label="Radar de dimensiones PME comparando avance declarado versus concreción real"
        >
          {/* Grilla poligonal concéntrica */}
          {anillos.map((nivel) => {
            const poly = datos
              .map((_, i) => {
                const p = getPunto(i, nivel);
                return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
              })
              .join(' ');
            return (
              <polygon
                key={nivel}
                points={poly}
                fill="none"
                stroke="var(--border-strong)"
                strokeWidth={nivel === 100 ? 1.2 : 0.8}
                strokeDasharray={nivel === 100 ? undefined : '3 3'}
                opacity={0.7}
              />
            );
          })}

          {/* Ejes radiales y etiquetas */}
          {datos.map((d, i) => {
            const fin = getPunto(i, 100);
            const labelPos = getPunto(i, 126);
            const anchor =
              Math.abs(labelPos.x - cx) < 10
                ? 'middle'
                : labelPos.x > cx
                  ? 'start'
                  : 'end';

            return (
              <g key={d.etiqueta}>
                <line
                  x1={cx}
                  y1={cy}
                  x2={fin.x}
                  y2={fin.y}
                  stroke="var(--border-strong)"
                  strokeWidth={0.9}
                  opacity={0.75}
                />
                <text
                  x={labelPos.x}
                  y={labelPos.y}
                  textAnchor={anchor}
                  dominantBaseline="middle"
                  className="fill-[var(--text-secondary)] text-[10px] font-semibold"
                >
                  {d.etiquetaCorta}
                </text>
              </g>
            );
          })}

          {/* Polígono Avance Declarado (línea punteada esmeralda) */}
          <polygon
            points={puntosDeclarado}
            fill="rgba(16, 185, 129, 0.08)"
            stroke="#10b981"
            strokeWidth={1.8}
            strokeDasharray="5 3"
            className="transition-all duration-500"
          />

          {/* Polígono Concreción Real Ponderada (área violeta rellena) */}
          <polygon
            points={puntosReal}
            fill="var(--accent-soft)"
            stroke="var(--accent)"
            strokeWidth={2.2}
            className="transition-all duration-500"
          />

          {/* Puntos interactivos por eje */}
          {datos.map((d, i) => {
            const pReal = getPunto(i, d.concrecionRealPct);
            const pDec = getPunto(i, d.declaradoPct);
            const isHover = hoverIdx === i;
            return (
              <g
                key={`pts-${d.etiqueta}`}
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
                className="cursor-pointer"
              >
                <circle
                  cx={pDec.x}
                  cy={pDec.y}
                  r={isHover ? 4.5 : 3}
                  fill="#10b981"
                  className="transition-all duration-200"
                />
                <circle
                  cx={pReal.x}
                  cy={pReal.y}
                  r={isHover ? 5.5 : 4}
                  fill="var(--accent)"
                  stroke="var(--bg-surface)"
                  strokeWidth={1.5}
                  className="transition-all duration-200"
                />
                {/* Área invisible amplia para facilitar hover */}
                <circle cx={pReal.x} cy={pReal.y} r={14} fill="transparent" />
              </g>
            );
          })}
        </svg>
      </div>

      {/* Tooltip / Lectura activa */}
      <div className="mt-2 min-h-[42px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3 py-2 text-center text-[11px] transition-colors">
        {activo ? (
          <div>
            <span className="font-semibold text-[var(--text-primary)]">{activo.etiqueta}:</span>{' '}
            <span className="font-mono font-semibold text-[var(--accent-text)]">
              Real {activo.concrecionRealPct}%
            </span>{' '}
            <span className="text-[var(--text-muted)]">vs.</span>{' '}
            <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-300">
              Declarado {activo.declaradoPct}%
            </span>
          </div>
        ) : (
          <span className="text-[var(--text-secondary)]">
            Pasa el cursor sobre los vértices del radar para comparar Real vs. Declarado
          </span>
        )}
      </div>
    </div>
  );
}

interface ScoreRingSVGProps {
  valor: number;
  size?: number;
  strokeWidth?: number;
}

export function ScoreRingSVG({ valor, size = 68, strokeWidth = 6 }: ScoreRingSVGProps) {
  const clamped = Math.max(0, Math.min(100, valor));
  const r = (size - strokeWidth) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;

  const strokeColor =
    clamped >= 80 ? '#10b981' : clamped >= 60 ? '#f59e0b' : '#ef4444';

  return (
    <div className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--border-subtle)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeDasharray={circ}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <span className="absolute font-mono text-sm font-bold text-[var(--text-primary)]">
        {clamped}%
      </span>
    </div>
  );
}
