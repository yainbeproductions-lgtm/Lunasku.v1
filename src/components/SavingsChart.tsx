import React, {useMemo, useState} from 'react';
import type {SavingsEntry} from '../types/savings';
import {
  buildSavingsBalanceTimeline,
  buildSavingsBarSeries,
} from '../utils/savingsMath';
import {
  formatDateID,
  formatRupiah,
  formatRupiahCompact,
} from '../utils/formatters';

interface SavingsChartProps {
  entries: SavingsEntry[];
  todayIso: string;
}

export const SavingsChart: React.FC<SavingsChartProps> = ({
  entries,
  todayIso,
}) => {
  const [barMode, setBarMode] = useState<'daily' | 'weekly'>('daily');
  const [hoveredBarIdx, setHoveredBarIdx] = useState<number | null>(null);
  const [hoveredLineIdx, setHoveredLineIdx] = useState<number | null>(null);

  const barPoints = useMemo(
    () => buildSavingsBarSeries(entries, todayIso, barMode),
    [entries, todayIso, barMode]
  );

  const linePoints = useMemo(
    () => buildSavingsBalanceTimeline(entries),
    [entries]
  );

  if (entries.length === 0) {
    return (
      <div className="flex h-48 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center dark:border-slate-800 dark:bg-slate-800/40">
        <p className="font-display text-sm font-semibold text-slate-700 dark:text-slate-200">
          Belum Ada Data untuk Grafik
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Catat setoran pertama Anda untuk melihat grafik setoran harian/mingguan dan pertumbuhan saldo.
        </p>
      </div>
    );
  }

  // Bar Chart dimensions
  const width = 640;
  const barHeight = 200;
  const padLeft = 64;
  const padRight = 20;
  const padTop = 18;
  const padBottom = 32;
  const barPlotW = width - padLeft - padRight;
  const barPlotH = barHeight - padTop - padBottom;

  const maxBarVal = Math.max(
    10_000,
    ...barPoints.map((p) => Math.max(p.depositAmount, p.withdrawalAmount))
  );
  const barYTicks = [0, 0.5, 1];
  const barSlotW = barPlotW / Math.max(1, barPoints.length);
  const activeBarIdx =
    hoveredBarIdx !== null && barPoints[hoveredBarIdx]
      ? hoveredBarIdx
      : barPoints.length - 1;
  const activeBar = barPoints[activeBarIdx];

  // Line Chart dimensions
  const lineHeight = 200;
  const linePlotW = width - padLeft - padRight;
  const linePlotH = lineHeight - padTop - padBottom;
  const minLineVal = Math.min(0, ...linePoints.map((p) => p.balance));
  const maxLineVal = Math.max(10_000, ...linePoints.map((p) => p.balance));
  const lineSpan = Math.max(1, maxLineVal - minLineVal);

  const getLineX = (idx: number) =>
    linePoints.length <= 1
      ? padLeft + linePlotW / 2
      : padLeft + (idx / (linePoints.length - 1)) * linePlotW;

  const getLineY = (val: number) =>
    padTop + linePlotH - ((val - minLineVal) / lineSpan) * linePlotH;

  const linePath =
    linePoints.length > 0
      ? linePoints
          .map(
            (p, i) =>
              `${i === 0 ? 'M' : 'L'} ${getLineX(i).toFixed(1)} ${getLineY(p.balance).toFixed(1)}`
          )
          .join(' ')
      : '';

  const lineAreaPath =
    linePoints.length > 1
      ? `${linePath} L ${getLineX(linePoints.length - 1).toFixed(1)} ${(padTop + linePlotH).toFixed(1)} L ${getLineX(0).toFixed(1)} ${(padTop + linePlotH).toFixed(1)} Z`
      : '';

  const activeLineIdx =
    hoveredLineIdx !== null && linePoints[hoveredLineIdx]
      ? hoveredLineIdx
      : linePoints.length - 1;
  const activeLinePoint = linePoints[activeLineIdx];
  const lineXStep = Math.max(1, Math.ceil(linePoints.length / 5));

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {/* Bar Chart: Harian / Mingguan */}
      <div className="space-y-3 rounded-xl border border-slate-100 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-900/60">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              {barMode === 'daily'
                ? 'Setoran 14 Hari Terakhir'
                : 'Setoran 8 Minggu Terakhir'}
            </h3>
            {activeBar && (
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                <span>{activeBar.label}: </span>
                <span className="font-mono font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                  +{formatRupiah(activeBar.depositAmount)}
                </span>
                {activeBar.withdrawalAmount > 0 && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono font-semibold text-amber-700 tabular-nums dark:text-amber-400">
                      -{formatRupiah(activeBar.withdrawalAmount)}
                    </span>
                  </>
                )}
              </p>
            )}
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => {
                setBarMode('daily');
                setHoveredBarIdx(null);
              }}
              aria-pressed={barMode === 'daily'}
              className={`min-h-[36px] rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                barMode === 'daily'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              Harian
            </button>
            <button
              type="button"
              onClick={() => {
                setBarMode('weekly');
                setHoveredBarIdx(null);
              }}
              aria-pressed={barMode === 'weekly'}
              className={`min-h-[36px] rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                barMode === 'weekly'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              Mingguan
            </button>
          </div>
        </div>

        <div className="w-full overflow-hidden">
          <svg
            viewBox={`0 0 ${width} ${barHeight}`}
            className="h-48 w-full select-none"
            role="img"
            aria-label="Grafik batang setoran dan penarikan tabungan"
          >
            {barYTicks.map((t) => {
              const val = maxBarVal * t;
              const y = padTop + barPlotH - t * barPlotH;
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
                    className="fill-slate-500 font-mono text-[10px] dark:fill-slate-400"
                  >
                    {formatRupiahCompact(val)}
                  </text>
                </g>
              );
            })}

            {barPoints.map((p, idx) => {
              const slotX = padLeft + idx * barSlotW;
              const hasWithdrawal = p.withdrawalAmount > 0;
              const singleBarW = Math.min(24, Math.max(8, barSlotW * 0.56));
              const depH = Math.max(
                p.depositAmount > 0 ? 3 : 0,
                (p.depositAmount / maxBarVal) * barPlotH
              );
              const witH = Math.max(
                p.withdrawalAmount > 0 ? 3 : 0,
                (p.withdrawalAmount / maxBarVal) * barPlotH
              );
              const depW = hasWithdrawal ? Math.max(6, singleBarW * 0.56) : singleBarW;
              const witW = hasWithdrawal ? Math.max(5, singleBarW * 0.44) : 0;
              const groupW = hasWithdrawal ? depW + witW + 2 : depW;
              const depX = slotX + (barSlotW - groupW) / 2;
              const witX = depX + depW + 2;
              const baseY = padTop + barPlotH;

              const showXLabel =
                barMode === 'weekly' ||
                idx === 0 ||
                idx === barPoints.length - 1 ||
                idx % 3 === 0;
              const isSelected = activeBarIdx === idx;

              return (
                <g key={p.key}>
                  {p.depositAmount > 0 && (
                    <rect
                      x={depX}
                      y={baseY - depH}
                      width={depW}
                      height={depH}
                      rx="3"
                      className={
                        isSelected
                          ? 'fill-emerald-500 dark:fill-emerald-400'
                          : 'fill-emerald-600/85 dark:fill-emerald-500/85'
                      }
                    />
                  )}
                  {hasWithdrawal && (
                    <rect
                      x={witX}
                      y={baseY - witH}
                      width={witW}
                      height={witH}
                      rx="2"
                      className="fill-amber-500 dark:fill-amber-400"
                    />
                  )}
                  {showXLabel && (
                    <text
                      x={slotX + barSlotW / 2}
                      y={barHeight - 10}
                      textAnchor="middle"
                      className="fill-slate-500 text-[10px] dark:fill-slate-400"
                    >
                      {p.label}
                    </text>
                  )}
                  <rect
                    x={slotX}
                    y={padTop}
                    width={barSlotW}
                    height={barPlotH}
                    fill="transparent"
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredBarIdx(idx)}
                    onMouseLeave={() => setHoveredBarIdx(null)}
                    onClick={() => setHoveredBarIdx(idx)}
                  />
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Line Chart: Saldo dari Waktu ke Waktu */}
      <div className="space-y-3 rounded-xl border border-slate-100 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-900/60">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              Saldo Terkumpul dari Waktu ke Waktu
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {linePoints.length} hari tercatat
            </p>
          </div>
          {activeLinePoint && (
            <div className="text-right">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {formatDateID(activeLinePoint.date)}:{' '}
              </span>
              <span className="font-mono text-sm font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                {formatRupiah(activeLinePoint.balance)}
              </span>
            </div>
          )}
        </div>

        <div className="w-full overflow-hidden">
          <svg
            viewBox={`0 0 ${width} ${lineHeight}`}
            className="h-48 w-full select-none"
            role="img"
            aria-label="Grafik garis pertumbuhan saldo tabungan"
          >
            <defs>
              <linearGradient id="savingsAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#059669" stopOpacity="0.24" />
                <stop offset="100%" stopColor="#059669" stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {[0, 0.5, 1].map((t) => {
              const val = minLineVal + lineSpan * t;
              const y = getLineY(val);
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
                    className="fill-slate-500 font-mono text-[10px] dark:fill-slate-400"
                  >
                    {formatRupiahCompact(val)}
                  </text>
                </g>
              );
            })}

            {lineAreaPath && (
              <path d={lineAreaPath} fill="url(#savingsAreaGrad)" />
            )}
            {linePoints.length > 1 && (
              <path
                d={linePath}
                fill="none"
                className="stroke-emerald-600 dark:stroke-emerald-400"
                strokeWidth="2.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {linePoints.map((p, i) => {
              const cx = getLineX(i);
              const cy = getLineY(p.balance);
              const farFromEnd =
                linePoints.length - 1 - i >= Math.max(1, Math.ceil(lineXStep * 0.5));
              const showLabel =
                i === 0 ||
                i === linePoints.length - 1 ||
                (i % lineXStep === 0 && farFromEnd);
              const isSelected = activeLineIdx === i;

              return (
                <g key={p.date}>
                  {showLabel && (
                    <text
                      x={cx}
                      y={lineHeight - 10}
                      textAnchor="middle"
                      className="fill-slate-500 text-[10px] dark:fill-slate-400"
                    >
                      {p.label}
                    </text>
                  )}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isSelected ? 5.5 : 3.5}
                    className="fill-emerald-600 stroke-white dark:fill-emerald-400 dark:stroke-slate-900"
                    strokeWidth="2"
                  />
                  <rect
                    x={cx - Math.max(12, linePlotW / Math.max(1, linePoints.length) / 2)}
                    y={padTop}
                    width={Math.max(24, linePlotW / Math.max(1, linePoints.length))}
                    height={linePlotH}
                    fill="transparent"
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredLineIdx(i)}
                    onMouseLeave={() => setHoveredLineIdx(null)}
                    onClick={() => setHoveredLineIdx(i)}
                  />
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </div>
  );
};
