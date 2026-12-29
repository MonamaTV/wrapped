import type { Comparison } from '../lib/distance';
import { hourLabel } from '../lib/format';
import { COLOURS } from '../lib/deck';
import { CHART, chartLabels, dashTo, fitSize, ROUTE, routePoint } from './geometry';

const FONT = { fontFamily: 'Overpass, "Helvetica Neue", sans-serif' };

interface SvgProps {
  label: string;
  className?: string;
}

/** Card 1: the big count, left aligned, with its unit underneath. */
export function BigCount({ value, unit, colour, label, className }: SvgProps & { value: string; unit: string; colour: string }) {
  const size = fitSize(value, 184, 342, -0.04);
  return (
    <svg role="img" aria-label={label} viewBox="0 0 340 230" preserveAspectRatio="xMinYMid meet" className={className} style={FONT}>
      <text x="-6" y={150} fontSize={size} fontWeight={900} letterSpacing={-size * 0.04} fill={colour}>
        {value}
      </text>
      <text x="0" y={210} fontSize={44} fontWeight={800} letterSpacing={-1} fill={colour}>
        {unit}
      </text>
    </svg>
  );
}

/** Card 2: the route from one city to another and back, filled as far as the person got. */
export function RouteSign({ comparison, label, className }: SvgProps & { comparison: Comparison }) {
  const L = ROUTE.length;
  const filled = comparison.fill * L;
  const p = routePoint(filled);
  const markerY = Math.min(Math.max(p.y, 90), 330);
  return (
    <svg role="img" aria-label={label} viewBox="0 0 334 420" preserveAspectRatio="xMidYMid meet" className={className} style={FONT}>
      <path d={ROUTE.path} fill="none" stroke="#FFFFFF" strokeOpacity={0.28} strokeWidth={30} strokeLinecap="round" />
      {filled > 0 && (
        <path d={ROUTE.path} fill="none" stroke="#FFFFFF" strokeWidth={30} strokeLinecap="round" strokeDasharray={`${filled} ${L}`} />
      )}
      {filled > 12 && (
        <path
          d={ROUTE.path}
          fill="none"
          stroke={COLOURS.green}
          strokeWidth={4}
          strokeDasharray={dashTo(filled - 8)}
        />
      )}
      <circle cx={p.x} cy={p.y} r={25} fill={COLOURS.yellow} />
      <g fill="#FFFFFF" fontWeight={800} fontSize={21} textAnchor="middle">
        <text x={122} y={20}>
          {comparison.route.from}
        </text>
        <text x={122} y={412}>
          {comparison.route.to}
        </text>
      </g>
      <g fill={COLOURS.yellow} fontWeight={800} fontSize={20}>
        <text x={208} y={markerY - 4}>
          {comparison.marker[0]}
        </text>
        <text x={208} y={markerY + 22}>
          {comparison.marker[1]}
        </text>
      </g>
    </svg>
  );
}

/** Card 3: speed-limit ring with the time inside. */
export function RingSign({ value, unit, label, className }: SvgProps & { value: string; unit: string }) {
  const size = fitSize(value, 138, 200, -0.04);
  return (
    <svg role="img" aria-label={label} viewBox="0 0 304 304" preserveAspectRatio="xMidYMid meet" className={className} style={FONT}>
      <circle cx={152} cy={152} r={137} fill="#FFFFFF" stroke={COLOURS.red} strokeWidth={30} />
      <text x={152} y={152 + size * 0.2} textAnchor="middle" fontSize={size} fontWeight={900} letterSpacing={-size * 0.04} fill={COLOURS.text}>
        {value}
      </text>
      <text x={152} y={152 + size * 0.2 + 46} textAnchor="middle" fontSize={30} fontWeight={800} fill={COLOURS.text}>
        {unit}
      </text>
    </svg>
  );
}

/** Card 4: trips by hour of day. */
export function HoursChart({ hours, highlight, label, className }: SvgProps & { hours: number[]; highlight: number[] }) {
  const max = Math.max(1, ...hours);
  const labels = chartLabels(highlight);
  return (
    <svg role="img" aria-label={label} viewBox="0 -4 334 270" preserveAspectRatio="xMidYMid meet" className={className} style={{ ...FONT, overflow: 'visible' }}>
      {hours.map((n, h) => {
        const height = n === 0 ? 0 : Math.max(4, (n / max) * CHART.maxH);
        return (
          <rect
            key={h}
            x={(h * CHART.step).toFixed(1)}
            y={CHART.base - height}
            width={CHART.bar}
            height={height}
            rx={2}
            fill={highlight.includes(h) ? COLOURS.yellow : '#8D97A1'}
          />
        );
      })}
      <g fill={COLOURS.yellow} fontSize={22} fontWeight={900} textAnchor="middle">
        {highlight.map((h) => (
          <text key={h} x={h * CHART.step + 5.2} y={CHART.base - Math.max(4, (hours[h]! / max) * CHART.maxH) - 6}>
            {hours[h]}
          </text>
        ))}
      </g>
      <path d="M0 233 H334" stroke="#FFFFFF" strokeWidth={2} />
      <g fill="#FFFFFF" fontSize={15} fontWeight={700}>
        {labels.map((h) => (
          <text key={h} x={h === 0 ? 0 : h === 23 ? 334 : h * CHART.step + 5.2} y={255} textAnchor={h === 0 ? 'start' : h === 23 ? 'end' : 'middle'}>
            {h === 12 ? '12' : hourLabel(h)}
          </text>
        ))}
      </g>
    </svg>
  );
}

/** Card 5: warning diamond with a moon. */
export function DiamondSign({ value, under, label, className }: SvgProps & { value: string; under: [string, string] }) {
  const size = fitSize(value, 112, 150, -0.045);
  return (
    <svg role="img" aria-label={label} viewBox="0 0 334 352" preserveAspectRatio="xMidYMid meet" className={className} style={FONT}>
      <rect x={59} y={68} width={216} height={216} rx={18} transform="rotate(45 167 176)" fill={COLOURS.text} />
      <rect x={70} y={79} width={194} height={194} rx={10} transform="rotate(45 167 176)" fill={COLOURS.yellow} />
      <path d="M178 66 A24 24 0 1 0 189 104 A20 20 0 0 1 178 66 Z" fill={COLOURS.text} />
      <text x={167} y={206} textAnchor="middle" fontSize={size} fontWeight={900} letterSpacing={-size * 0.045} fill={COLOURS.text}>
        {value}
      </text>
      <text x={167} y={234} textAnchor="middle" fontSize={22} fontWeight={800} fill={COLOURS.text}>
        {under[0]}
      </text>
      <text x={167} y={260} textAnchor="middle" fontSize={22} fontWeight={800} fill={COLOURS.text}>
        {under[1]}
      </text>
    </svg>
  );
}

/** Card 7: stop sign. */
export function StopSign({ value, unit, label, className }: SvgProps & { value: string; unit: string }) {
  const size = fitSize(value, 142, 220, -0.042);
  return (
    <svg role="img" aria-label={label} viewBox="0 0 334 318" preserveAspectRatio="xMidYMid meet" className={className} style={FONT}>
      <path d="M108 8 H226 L310 92 V226 L226 310 H108 L24 226 V92 Z" fill="#FFFFFF" />
      <path d="M113 20 H221 L298 97 V221 L221 298 H113 L36 221 V97 Z" fill={COLOURS.red} />
      <text x={167} y={190} textAnchor="middle" fontSize={size} fontWeight={900} letterSpacing={-size * 0.042} fill="#FFFFFF">
        {value}
      </text>
      <text x={167} y={232} textAnchor="middle" fontSize={28} fontWeight={800} fill="#FFFFFF">
        {unit}
      </text>
    </svg>
  );
}

/** Spending: a toll-plaza board above a boom gate. */
export function TollSign({ eyebrow, value, label, className }: SvgProps & { eyebrow: string; value: string }) {
  const size = fitSize(value, 92, 236, -0.03);
  return (
    <svg role="img" aria-label={label} viewBox="0 0 334 330" preserveAspectRatio="xMidYMid meet" className={className} style={FONT}>
      <rect x={22} y={10} width={290} height={196} rx={18} fill={COLOURS.tar} />
      <rect x={32} y={20} width={270} height={176} rx={11} fill="none" stroke="#FFFFFF" strokeWidth={4} />
      <text x={167} y={70} textAnchor="middle" fontSize={26} fontWeight={800} fill="#FFFFFF">
        {eyebrow}
      </text>
      <text x={167} y={110 + size * 0.36} textAnchor="middle" fontSize={size} fontWeight={900} letterSpacing={-size * 0.03} fill={COLOURS.yellow}>
        {value}
      </text>
      <rect x={60} y={206} width={14} height={110} fill={COLOURS.tar} />
      <rect x={260} y={206} width={14} height={110} fill={COLOURS.tar} />
      <rect x={40} y={290} width={54} height={30} rx={4} fill={COLOURS.tar} />
      <g>
        {Array.from({ length: 5 }, (_, i) => (
          <rect key={i} x={94 + i * 34} y={286} width={34} height={14} fill={i % 2 ? '#FFFFFF' : COLOURS.red} />
        ))}
      </g>
    </svg>
  );
}
