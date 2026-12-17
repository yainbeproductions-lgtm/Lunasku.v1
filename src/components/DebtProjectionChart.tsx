import React, {useMemo, useState} from 'react';
import type {Debt} from '../types/debt';
import {calculateDebtSummary} from '../utils/debtMath';
import {formatMonthYearID, formatRupiah, formatRupiahCompact} from '../utils/formatters';

interface DebtProjectionChartProps {
  debts: Debt[];
  todayIso: string;
}

interface ChartPoint {
  monthOffset: number;
  label: string;
  dateIso: string;
  totalRemaining: number;
}

export const DebtProjectionChart: React.FC<DebtProjectionChartProps> = ({
  debts,
  todayIso,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const points = useMemo<ChartPoint[]>(() => {
    const activeDebts = debts.filter((d) => d.remainingBalance > 0);
    if (activeDebts.length === 0) return [];

    const totalNow = activeDebts.reduce((s, d) => s + d.remainingBalance, 0);
    const summaries = activeDebts.map((d) => calculateDebtSummary(d, todayIso));
    const maxMonths = Math.min(
      36,
      Math.max(1, ...summaries.map((s) => s.schedule.length))
    );

    const [yStr, mStr] = todayIso.split('-');
    const baseY = Number(yStr);
    const baseM = Number(mStr);

    const result: ChartPoint[] = [
      {
        monthOffset: 0,
        label: formatMonthYearID(todayIso),
        dateIso: todayIso,
        totalRemaining: totalNow,
      },
    ];

    for (let m = 1; m <= maxMonths; m++) {
      let sum = 0;
      for (const s of summaries) {
        if (m <= s.schedule.length) {
          sum += s.schedule[m - 1].remainingBalance;
        }
      }

      const totalM = baseY * 12 + (baseM - 1) + m;
      const py = Math.floor(totalM / 12);
      const pm = (totalM % 12) + 1;
      const ymIso = `${py}-${String(pm).padStart(2, '0')}-01`;

      result.push({
        monthOffset: m,
        label: formatMonthYearID(ymIso),
        dateIso: ymIso,
        totalRemaining: sum,
      });

      if (sum === 0) break;
    }

    return result;
  }, [debts, todayIso]);

  if (points.length === 0) {
    return (
      <div className="flex h-56 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center dark:border-slate-800 dark:bg-slate-800/40">
        <p className="font-display text-base font-semibold text-emerald-700 dark:text-emerald-400">
          Tidak Ada Sisa Hutang Aktif
        </p>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Grafik proyeksi pelunasan akan tampil otomatis saat Anda memiliki hutang aktif.
        </p>
      </div>
    );
  }

  const width = 640;
  const height = 220;
  const padLeft = 76;
  const padRight = 32;
  const padTop = 18;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxVal = Math.max(1, ...points.map((p) => p.totalRemaining));
  const yTicks = [0, 0.25, 0.5, 0.75, 1];

  const getX = (idx: number) =>
    points.length === 1
      ? padLeft + plotW / 2
      : padLeft + (idx / (points.length - 1)) * plotW;

  const getY = (val: number) => padTop + plotH - (val / maxVal) * plotH;

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(p.totalRemaining).toFixed(1)}`)
    .join(' ');

  const areaPath = `${linePath} L ${getX(points.length - 1).toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${getX(0).toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;

  const activePoint =
    hoveredIdx !== null && points[hoveredIdx]
      ? points[hoveredIdx]
      : points[0];

  const xStep = Math.max(1, Math.ceil(points.length / 5));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="text-xs text-slate-500 dark:text-slate-400">
          <span>Proyeksi otomatis berdasarkan cicilan bulanan</span>
          <span aria-hidden="true"> · </span>
          <span>{points.length - 1} bulan ke depan</span>
        </div>
        <div className="text-right">
          <span className="text-xs text-slate-500 dark:text-slate-400">{activePoint.label}: </span>
          <span className="font-mono text-sm font-semibold text-sky-800 tabular-nums dark:text-sky-400">
            {formatRupiah(activePoint.totalRemaining)}
          </span>
        </div>
      </div>

      <div className="relative w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-52 w-full select-none"
          role="img"
          aria-label="Grafik proyeksi sisa hutang dari bulan ke bulan"
        >
          <defs>
            <linearGradient id="debtAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0284C7" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#059669" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {yTicks.map((t) => {
            const val = maxVal * t;
            const y = getY(val);
            return (
              <g key={t}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  className="stroke-slate-200 dark:stroke-slate-800"
                  strokeDasharray={t === 0 ? undefined : '4 4'}
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-500 text-[10px] font-mono dark:fill-slate-400"
                >
                  {formatRupiahCompact(val)}
                </text>
              </g>
            );
          })}

          <path d={areaPath} fill="url(#debtAreaGrad)" />
          <path
            d={linePath}
            fill="none"
            className="stroke-sky-700 dark:stroke-sky-400"
            strokeWidth="2.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {points.map((p, i) => {
            const cx = getX(i);
            const cy = getY(p.totalRemaining);
            const farEnoughFromEnd = points.length - 1 - i >= Math.max(2, Math.ceil(xStep * 0.6));
            const showLabel =
              i === 0 ||
              i === points.length - 1 ||
              (i % xStep === 0 && farEnoughFromEnd);
            const isHovered = hoveredIdx === i;

            return (
              <g key={p.monthOffset}>
                {showLabel && (
                  <text
                    x={cx}
                    y={height - 10}
                    textAnchor="middle"
                    className="fill-slate-500 text-[10px] dark:fill-slate-400"
                  >
                    {p.label}
                  </text>
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isHovered ? 6 : 3.5}
                  className={
                    p.totalRemaining === 0
                      ? 'fill-emerald-600 stroke-white dark:fill-emerald-400 dark:stroke-slate-900'
                      : 'fill-sky-700 stroke-white dark:fill-sky-400 dark:stroke-slate-900'
                  }
                  strokeWidth="2"
                />
                <rect
                  x={cx - Math.max(10, plotW / points.length / 2)}
                  y={padTop}
                  width={Math.max(20, plotW / points.length)}
                  height={plotH}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(i)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => setHoveredIdx(i)}
                />
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};
