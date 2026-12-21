import React from 'react';

interface RingProps {
  value: number;
  max: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  trackColor?: string;
  children?: React.ReactNode;
}

export function ProgressRing({
  value,
  max,
  size = 104,
  strokeWidth = 9,
  color = 'var(--ms-accent)',
  trackColor = 'var(--ms-grid-line)',
  children,
}: RingProps) {
  const safeMax = Math.max(1, max);
  const pct = Math.max(0, Math.min(1, value / safeMax));
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - pct);

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 450ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        {children}
      </div>
    </div>
  );
}

interface LinePoint {
  label: string;
  value: number;
}

interface AreaLineChartProps {
  data: LinePoint[];
  unit: string;
  color?: string;
  height?: number;
  lowThreshold?: number;
  highThreshold?: number;
}

export function AreaLineChart({
  data,
  unit,
  color = 'var(--ms-accent)',
  height = 180,
  lowThreshold,
  highThreshold,
}: AreaLineChartProps) {
  if (!data.length) {
    return (
      <div
        style={{ height }}
        className="flex items-center justify-center text-sm text-ink-faint border border-dashed border-line-strong rounded-2xl"
      >
        Registre mais medições para visualizar o gráfico.
      </div>
    );
  }

  const w = 520;
  const h = height;
  const padX = 34;
  const padY = 20;
  const vals = data.map((d) => d.value);
  if (lowThreshold !== undefined) vals.push(lowThreshold);
  if (highThreshold !== undefined) vals.push(highThreshold);
  const rawMin = Math.min(...vals);
  const rawMax = Math.max(...vals);
  const spread = Math.max(4, rawMax - rawMin);
  const minVal = rawMin - spread * 0.12;
  const maxVal = rawMax + spread * 0.12;

  const xOf = (i: number) =>
    data.length === 1 ? w / 2 : padX + (i / (data.length - 1)) * (w - padX * 2);
  const yOf = (v: number) => h - padY - ((v - minVal) / (maxVal - minVal)) * (h - padY * 2);

  const linePath = data
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(d.value).toFixed(1)}`)
    .join(' ');
  const areaPath =
    data.length > 1
      ? `${linePath} L ${xOf(data.length - 1).toFixed(1)} ${h - padY} L ${xOf(0).toFixed(1)} ${h - padY} Z`
      : '';

  const gradId = `grad-${color.replace(/[^a-z0-9]/gi, '')}`;
  const last = data[data.length - 1];
  const lastX = xOf(data.length - 1);
  const lastY = yOf(last.value);

  return (
    <div className="w-full overflow-hidden">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto block" role="img" aria-label={`Gráfico em ${unit}`}>
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.28" />
            <stop offset="100%" stopColor={color} stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {[0, 0.5, 1].map((t) => {
          const y = padY + t * (h - padY * 2);
          const v = maxVal - t * (maxVal - minVal);
          return (
            <g key={t}>
              <line x1={padX} x2={w - padX} y1={y} y2={y} stroke="var(--ms-grid-line)" strokeDasharray="3 4" />
              <text x={2} y={y + 4} fill="var(--ms-text-faint)" fontSize="10" fontFamily="JetBrains Mono, monospace">
                {Math.round(v)}
              </text>
            </g>
          );
        })}

        {lowThreshold !== undefined && (
          <line
            x1={padX}
            x2={w - padX}
            y1={yOf(lowThreshold)}
            y2={yOf(lowThreshold)}
            stroke="#FF8F5E"
            strokeWidth="1.2"
            strokeDasharray="5 4"
            opacity="0.75"
          />
        )}
        {highThreshold !== undefined && (
          <line
            x1={padX}
            x2={w - padX}
            y1={yOf(highThreshold)}
            y2={yOf(highThreshold)}
            stroke="#FF5C5C"
            strokeWidth="1.2"
            strokeDasharray="5 4"
            opacity="0.75"
          />
        )}

        {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}
        <path d={linePath} fill="none" stroke={color} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />

        {data.map((d, i) => (
          <g key={`${d.label}-${i}`}>
            <circle cx={xOf(i)} cy={yOf(d.value)} r={i === data.length - 1 ? 5 : 3.2} fill={color} stroke="var(--ms-bg)" strokeWidth="1.5" />
            {(data.length <= 7 || i === 0 || i === data.length - 1 || i % Math.ceil(data.length / 5) === 0) && (
              <text
                x={xOf(i)}
                y={h - 4}
                textAnchor="middle"
                fill="var(--ms-text-faint)"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
              >
                {d.label}
              </text>
            )}
          </g>
        ))}

        <g transform={`translate(${Math.min(w - 92, Math.max(padX, lastX - 38))}, ${Math.max(4, lastY - 26)})`}>
          <rect width="74" height="19" rx="6" fill={color} />
          <text
            x="37"
            y="13"
            textAnchor="middle"
            fill="var(--ms-accent-ink)"
            fontSize="10"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
          >
            {last.value} {unit}
          </text>
        </g>
      </svg>
    </div>
  );
}

interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

export function MuscleDonutChart({ slices }: { slices: DonutSlice[] }) {
  const total = slices.reduce((acc, s) => acc + s.value, 0);
  if (total === 0) {
    return (
      <div className="text-sm text-ink-faint py-6 text-center">
        Registre séries para ver seu foco muscular.
      </div>
    );
  }
  const size = 132;
  const stroke = 16;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  let cumulative = 0;

  return (
    <div className="flex items-center gap-6 flex-wrap">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90 shrink-0">
        {slices.map((slice) => {
          const frac = slice.value / total;
          const dash = frac * c;
          const offset = -cumulative * c;
          cumulative += frac;
          return (
            <circle
              key={slice.label}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={slice.color}
              strokeWidth={stroke}
              strokeDasharray={`${dash} ${c - dash}`}
              strokeDashoffset={offset}
            />
          );
        })}
      </svg>
      <div className="flex-1 min-w-[140px] space-y-2">
        {slices.map((s) => {
          const pct = Math.round((s.value / total) * 100);
          return (
            <div key={s.label} className="flex items-center justify-between text-sm gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                <span className="text-ink-soft truncate">{s.label}</span>
              </div>
              <span className="font-mono tabular-nums text-ink font-medium">{pct}%</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function MuscleAnatomySvg({ muscleGroup }: { muscleGroup: string }) {
  const g = muscleGroup.toLowerCase();
  const isChest = g.includes('peit');
  const isShoulders = g.includes('ombr') || g.includes('delto');
  const isArms = g.includes('bíc') || g.includes('bic') || g.includes('tríc') || g.includes('tric') || g.includes('braç');
  const isBack = g.includes('cost') || g.includes('dorsal');
  const isLegs = g.includes('perna') || g.includes('coxa') || g.includes('quad') || g.includes('glút') || g.includes('panturr');
  const isCore = g.includes('abd') || g.includes('core');

  const hi = 'var(--ms-accent)';
  const base = 'var(--ms-elevated-hover)';

  return (
    <svg viewBox="0 0 110 150" className="w-20 h-28 shrink-0" aria-label={`Mapa muscular: ${muscleGroup}`}>
      {/* Head */}
      <circle cx="55" cy="18" r="10" fill={base} stroke="var(--ms-border-strong)" strokeWidth="1" />
      {/* Shoulders */}
      <ellipse cx="30" cy="40" rx="10" ry="7" fill={isShoulders ? hi : base} opacity={isShoulders ? 0.95 : 0.85} />
      <ellipse cx="80" cy="40" rx="10" ry="7" fill={isShoulders ? hi : base} opacity={isShoulders ? 0.95 : 0.85} />
      {/* Torso / Chest */}
      <path
        d="M36 36 Q55 32 74 36 L72 60 Q55 64 38 60 Z"
        fill={isChest || isBack ? hi : base}
        opacity={isChest || isBack ? 0.95 : 0.85}
      />
      {/* Core / Abs */}
      <path d="M40 62 L70 62 L66 86 L44 86 Z" fill={isCore ? hi : base} opacity={isCore ? 0.95 : 0.78} />
      {/* Arms */}
      <rect x="20" y="47" width="11" height="36" rx="5.5" transform="rotate(8 25 65)" fill={isArms ? hi : base} opacity={isArms ? 0.95 : 0.8} />
      <rect x="79" y="47" width="11" height="36" rx="5.5" transform="rotate(-8 84 65)" fill={isArms ? hi : base} opacity={isArms ? 0.95 : 0.8} />
      {/* Legs */}
      <rect x="38" y="90" width="14" height="50" rx="6" fill={isLegs ? hi : base} opacity={isLegs ? 0.95 : 0.8} />
      <rect x="58" y="90" width="14" height="50" rx="6" fill={isLegs ? hi : base} opacity={isLegs ? 0.95 : 0.8} />
    </svg>
  );
}
