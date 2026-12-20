import React, { useMemo, useState } from 'react';
import type { AttendanceRecord, FilterState } from '../types/attendance';
import { sortMonthsChronologically } from '../utils/attendanceParser';

interface InteractiveChartsProps {
  allRecords: AttendanceRecord[];
  filteredRecords: AttendanceRecord[];
  filters: FilterState;
  onToggleMonth: (month: string) => void;
  onToggleCategory: (category: string) => void;
  onToggleShift: (shift: string) => void;
  onSelectDiscipline: (discipline: FilterState['discipline']) => void;
}

export const InteractiveCharts: React.FC<InteractiveChartsProps> = ({
  allRecords,
  filteredRecords,
  filters,
  onToggleMonth,
  onToggleCategory,
  onToggleShift,
  onSelectDiscipline,
}) => {
  const [chartMetric, setChartMetric] = useState<'days' | 'hours'>('days');
  const [chartStyle, setChartStyle] = useState<'bar' | 'trend'>('bar');
  const [groupMode, setGroupMode] = useState<'category' | 'shift'>('category');
  const [shiftMetric, setShiftMetric] = useState<'rate' | 'hours' | 'days'>('rate');
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);
  const [hoveredSlice, setHoveredSlice] = useState<
    'onTime' | 'lateIn' | 'earlyOut' | null
  >(null);

  // 1. Monthly Trend Data
  const monthlyData = useMemo(() => {
    const baseRecords = allRecords.filter((r) => {
      if (filters.category !== 'all' && r.category !== filters.category)
        return false;
      if (filters.shift !== 'all' && r.shift !== filters.shift) return false;
      if (
        filters.selectedEmployeeId &&
        r.employeeId !== filters.selectedEmployeeId
      )
        return false;
      return true;
    });

    const map = new Map<
      string,
      {
        month: string;
        onTime: number;
        lateIn: number;
        earlyOut: number;
        missingLate: number;
        missingEarly: number;
      }
    >();

    baseRecords.forEach((r) => {
      const m = map.get(r.attendanceMonth) ?? {
        month: r.attendanceMonth,
        onTime: 0,
        lateIn: 0,
        earlyOut: 0,
        missingLate: 0,
        missingEarly: 0,
      };
      m.onTime += r.onTime;
      m.lateIn += r.lateIn;
      m.earlyOut += r.earlyOut;
      m.missingLate += r.missingHoursLateIn;
      m.missingEarly += r.missingHoursEarlyOut;
      map.set(r.attendanceMonth, m);
    });

    const sortedKeys = sortMonthsChronologically(Array.from(map.keys()));
    return sortedKeys.map((k) => map.get(k)!);
  }, [allRecords, filters.category, filters.shift, filters.selectedEmployeeId]);

  const maxMonthlyVal = useMemo(() => {
    if (monthlyData.length === 0) return 10;
    const max = Math.max(
      ...monthlyData.map((m) =>
        chartMetric === 'days'
          ? m.onTime + m.lateIn + m.earlyOut
          : m.missingLate + m.missingEarly
      )
    );
    return max > 0 ? max : 10;
  }, [monthlyData, chartMetric]);

  // 2. Discipline Composition (Donut)
  const composition = useMemo(() => {
    let onTime = 0;
    let lateIn = 0;
    let earlyOut = 0;
    filteredRecords.forEach((r) => {
      onTime += r.onTime;
      lateIn += r.lateIn;
      earlyOut += r.earlyOut;
    });
    const total = onTime + lateIn + earlyOut;
    return {
      onTime,
      lateIn,
      earlyOut,
      total,
      onTimePct: total > 0 ? (onTime / total) * 100 : 0,
      latePct: total > 0 ? (lateIn / total) * 100 : 0,
      earlyPct: total > 0 ? (earlyOut / total) * 100 : 0,
    };
  }, [filteredRecords]);

  // 3. Category & Shift Comparison
  const categoryChartData = useMemo(() => {
    const baseRecords = allRecords.filter((r) => {
      if (filters.month !== 'all' && r.attendanceMonth !== filters.month)
        return false;
      if (filters.shift !== 'all' && r.shift !== filters.shift) return false;
      if (
        filters.selectedEmployeeId &&
        r.employeeId !== filters.selectedEmployeeId
      )
        return false;
      return true;
    });

    const map = new Map<
      string,
      {
        label: string;
        employees: Set<string>;
        records: number;
        onTime: number;
        lateIn: number;
        earlyOut: number;
        missingHours: number;
      }
    >();

    baseRecords.forEach((r) => {
      const cat = (r.category || '').trim() || 'Lainnya';
      const c = map.get(cat) ?? {
        label: cat,
        employees: new Set<string>(),
        records: 0,
        onTime: 0,
        lateIn: 0,
        earlyOut: 0,
        missingHours: 0,
      };
      c.employees.add(r.employeeId || r.employeeName);
      c.records += 1;
      c.onTime += r.onTime;
      c.lateIn += r.lateIn;
      c.earlyOut += r.earlyOut;
      c.missingHours += r.missingHoursLateIn + r.missingHoursEarlyOut;
      map.set(cat, c);
    });

    const list = Array.from(map.values()).map((c) => ({
      ...c,
      employeeCount: c.employees.size,
    }));

    if (shiftMetric === 'hours') {
      return list.sort((a, b) => b.missingHours - a.missingHours);
    }
    if (shiftMetric === 'days') {
      return list.sort((a, b) => b.onTime - a.onTime);
    }
    return list.sort((a, b) => {
      const rateA =
        a.onTime + a.lateIn + a.earlyOut > 0
          ? a.onTime / (a.onTime + a.lateIn + a.earlyOut)
          : 0;
      const rateB =
        b.onTime + b.lateIn + b.earlyOut > 0
          ? b.onTime / (b.onTime + b.lateIn + b.earlyOut)
          : 0;
      return rateB - rateA;
    });
  }, [allRecords, filters.month, filters.shift, filters.selectedEmployeeId, shiftMetric]);

  const shiftData = useMemo(() => {
    const baseRecords = allRecords.filter((r) => {
      if (filters.category !== 'all' && r.category !== filters.category)
        return false;
      if (filters.month !== 'all' && r.attendanceMonth !== filters.month)
        return false;
      if (
        filters.selectedEmployeeId &&
        r.employeeId !== filters.selectedEmployeeId
      )
        return false;
      return true;
    });

    const map = new Map<
      string,
      {
        shift: string;
        category: string;
        records: number;
        onTime: number;
        lateIn: number;
        earlyOut: number;
        missingHours: number;
      }
    >();

    baseRecords.forEach((r) => {
      const s = map.get(r.shift) ?? {
        shift: r.shift,
        category: r.category,
        records: 0,
        onTime: 0,
        lateIn: 0,
        earlyOut: 0,
        missingHours: 0,
      };
      s.records += 1;
      s.onTime += r.onTime;
      s.lateIn += r.lateIn;
      s.earlyOut += r.earlyOut;
      s.missingHours += r.missingHoursLateIn + r.missingHoursEarlyOut;
      map.set(r.shift, s);
    });

    const list = Array.from(map.values());
    if (shiftMetric === 'hours') {
      return list.sort((a, b) => b.missingHours - a.missingHours);
    }
    if (shiftMetric === 'days') {
      return list.sort((a, b) => b.onTime - a.onTime);
    }
    return list.sort((a, b) => {
      const rateA =
        a.onTime + a.lateIn + a.earlyOut > 0
          ? a.onTime / (a.onTime + a.lateIn + a.earlyOut)
          : 0;
      const rateB =
        b.onTime + b.lateIn + b.earlyOut > 0
          ? b.onTime / (b.onTime + b.lateIn + b.earlyOut)
          : 0;
      return rateB - rateA;
    });
  }, [allRecords, filters.category, filters.month, filters.selectedEmployeeId, shiftMetric]);

  const activeGroupList = groupMode === 'category' ? categoryChartData : shiftData;

  const maxShiftHours = useMemo(() => {
    return Math.max(1, ...activeGroupList.map((s) => s.missingHours));
  }, [activeGroupList]);

  const maxShiftDays = useMemo(() => {
    return Math.max(1, ...activeGroupList.map((s) => s.onTime));
  }, [activeGroupList]);

  // SVG Donut geometry
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const onTimeLen = (composition.onTimePct / 100) * circumference;
  const lateLen = (composition.latePct / 100) * circumference;
  const earlyLen = (composition.earlyPct / 100) * circumference;

  const centerReadout = useMemo(() => {
    if (hoveredSlice === 'onTime') {
      return {
        pct: `${composition.onTimePct.toFixed(1)}%`,
        label: `${composition.onTime.toLocaleString('id-ID')} On Time`,
        color: 'text-emerald-700',
      };
    }
    if (hoveredSlice === 'lateIn') {
      return {
        pct: `${composition.latePct.toFixed(1)}%`,
        label: `${composition.lateIn.toLocaleString('id-ID')} Late in`,
        color: 'text-amber-700',
      };
    }
    if (hoveredSlice === 'earlyOut') {
      return {
        pct: `${composition.earlyPct.toFixed(1)}%`,
        label: `${composition.earlyOut.toLocaleString('id-ID')} Early out`,
        color: 'text-rose-700',
      };
    }
    return {
      pct: `${composition.onTimePct.toFixed(1)}%`,
      label: 'On Time',
      color: 'text-slate-900',
    };
  }, [hoveredSlice, composition]);

  // Trend Line SVG geometry
  const trendGeometry = useMemo(() => {
    const W = 640;
    const H = 200;
    const padX = 36;
    const padTop = 24;
    const padBottom = 16;
    const plotW = W - padX * 2;
    const plotH = H - padTop - padBottom;

    const points = monthlyData.map((m, idx) => {
      const val =
        chartMetric === 'days'
          ? m.onTime
          : m.missingLate + m.missingEarly;
      const maxVal =
        chartMetric === 'days'
          ? Math.max(1, ...monthlyData.map((x) => x.onTime))
          : Math.max(
              1,
              ...monthlyData.map((x) => x.missingLate + x.missingEarly)
            );
      const x =
        monthlyData.length === 1
          ? W / 2
          : padX + (idx / (monthlyData.length - 1)) * plotW;
      const y = padTop + plotH - (val / maxVal) * plotH;
      return { x, y, val, monthData: m };
    });

    const linePath = points
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
    const areaPath =
      points.length > 0
        ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(
            H - padBottom
          ).toFixed(1)} L ${points[0].x.toFixed(1)} ${(
            H - padBottom
          ).toFixed(1)} Z`
        : '';

    return { W, H, padBottom, points, linePath, areaPath };
  }, [monthlyData, chartMetric]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Chart 1: Interactive Monthly Bar & Trend Chart (8 cols) */}
        <div className="xl:col-span-8 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Grafik Tren Presensi Bulanan
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Arahkan kursor untuk detail atau klik bulan untuk memfilter data
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setChartStyle('bar')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    chartStyle === 'bar'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Batang
                </button>
                <button
                  type="button"
                  onClick={() => setChartStyle('trend')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    chartStyle === 'trend'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Kurva Tren
                </button>
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setChartMetric('days')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    chartMetric === 'days'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Hari Kehadiran
                </button>
                <button
                  type="button"
                  onClick={() => setChartMetric('hours')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    chartMetric === 'hours'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Jam Hilang
                </button>
              </div>
            </div>
          </div>

          <div className="relative pt-6 pb-2">
            {monthlyData.length === 0 ? (
              <div className="h-60 flex items-center justify-center text-xs text-slate-500">
                Tidak ada data bulanan yang tersedia.
              </div>
            ) : chartStyle === 'bar' ? (
              <div className="overflow-x-auto">
                <div className="min-w-[460px] h-60 flex items-end gap-3 pt-10 pb-2 px-3 border-b border-slate-200 relative">
                  {/* Horizontal background reference lines */}
                  <div className="absolute inset-x-3 top-10 bottom-2 pointer-events-none flex flex-col justify-between">
                    {[100, 50, 0].map((tick) => (
                      <div
                        key={tick}
                        className="w-full border-t border-dashed border-slate-100"
                      />
                    ))}
                  </div>

                  {monthlyData.map((m) => {
                    const isActive = filters.month === m.month;
                    const isHovered = hoveredMonth === m.month;
                    const isDimmed =
                      filters.month !== 'all' && filters.month !== m.month;
                    const val1 =
                      chartMetric === 'days' ? m.onTime : m.missingLate;
                    const val2 =
                      chartMetric === 'days' ? m.lateIn : m.missingEarly;
                    const val3 = chartMetric === 'days' ? m.earlyOut : 0;
                    const total = val1 + val2 + val3;
                    const pctHeight = Math.max(
                      total > 0 ? 10 : 3,
                      Math.round((total / maxMonthlyVal) * 100)
                    );

                    const h1 = total > 0 ? (val1 / total) * 100 : 0;
                    const h2 = total > 0 ? (val2 / total) * 100 : 0;
                    const h3 = total > 0 ? (val3 / total) * 100 : 0;
                    const totalDays = m.onTime + m.lateIn + m.earlyOut;
                    const onTimeRate =
                      totalDays > 0 ? (m.onTime / totalDays) * 100 : 0;

                    return (
                      <div
                        key={m.month}
                        className="flex-1 h-full flex flex-col items-center justify-end relative"
                      >
                        {/* Anchored zero-shift tooltip */}
                        {isHovered && (
                          <div className="absolute -top-2 left-1/2 -translate-x-1/2 z-20 pointer-events-none w-48 bg-slate-900 text-white rounded-lg px-3 py-2 shadow-lg text-[11px] tabular-nums animate-panel-enter">
                            <div className="font-semibold text-white flex items-center justify-between gap-2 pb-1 border-b border-slate-700">
                              <span className="truncate">{m.month}</span>
                              <span className="text-emerald-300 font-mono">
                                {onTimeRate.toFixed(1)}%
                              </span>
                            </div>
                            {chartMetric === 'days' ? (
                              <div className="pt-1 space-y-0.5">
                                <div className="flex justify-between">
                                  <span className="text-slate-300">On Time</span>
                                  <span className="font-mono text-emerald-300">
                                    {m.onTime} hr
                                  </span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-slate-300">Late in</span>
                                  <span className="font-mono text-amber-300">
                                    {m.lateIn} hr
                                  </span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-slate-300">Early out</span>
                                  <span className="font-mono text-rose-300">
                                    {m.earlyOut} hr
                                  </span>
                                </div>
                              </div>
                            ) : (
                              <div className="pt-1 space-y-0.5">
                                <div className="flex justify-between">
                                  <span className="text-slate-300">Late in</span>
                                  <span className="font-mono text-amber-300">
                                    {m.missingLate} jam
                                  </span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-slate-300">Early out</span>
                                  <span className="font-mono text-rose-300">
                                    {m.missingEarly} jam
                                  </span>
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => onToggleMonth(m.month)}
                          onMouseEnter={() => setHoveredMonth(m.month)}
                          onMouseLeave={() => setHoveredMonth(null)}
                          className={`w-full h-full flex flex-col items-center justify-end group cursor-pointer transition-opacity ${
                            isDimmed
                              ? 'opacity-35 hover:opacity-80'
                              : 'opacity-100'
                          }`}
                        >
                          <span className="font-mono text-[11px] font-semibold text-slate-700 mb-1.5 tabular-nums">
                            {total}
                          </span>
                          <div
                            className={`w-full max-w-[54px] rounded-t-md overflow-hidden flex flex-col-reverse transition-all duration-200 ${
                              isActive
                                ? 'ring-2 ring-sky-600 ring-offset-2'
                                : isHovered
                                ? 'brightness-95 scale-[1.03]'
                                : ''
                            }`}
                            style={{ height: `${pctHeight}%` }}
                          >
                            {chartMetric === 'days' ? (
                              <>
                                {h1 > 0 && (
                                  <div
                                    className="w-full bg-emerald-600 transition-all duration-200"
                                    style={{ height: `${h1}%` }}
                                  />
                                )}
                                {h2 > 0 && (
                                  <div
                                    className="w-full bg-amber-500 transition-all duration-200"
                                    style={{ height: `${h2}%` }}
                                  />
                                )}
                                {h3 > 0 && (
                                  <div
                                    className="w-full bg-rose-500 transition-all duration-200"
                                    style={{ height: `${h3}%` }}
                                  />
                                )}
                              </>
                            ) : (
                              <>
                                {h1 > 0 && (
                                  <div
                                    className="w-full bg-amber-500 transition-all duration-200"
                                    style={{ height: `${h1}%` }}
                                  />
                                )}
                                {h2 > 0 && (
                                  <div
                                    className="w-full bg-rose-500 transition-all duration-200"
                                    style={{ height: `${h2}%` }}
                                  />
                                )}
                                {total === 0 && (
                                  <div className="w-full h-full bg-slate-200" />
                                )}
                              </>
                            )}
                          </div>
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Month X-Axis Labels */}
                <div className="min-w-[460px] flex items-center gap-3 px-3 pt-2">
                  {monthlyData.map((m) => {
                    const isActive = filters.month === m.month;
                    return (
                      <button
                        key={`lbl-${m.month}`}
                        type="button"
                        onClick={() => onToggleMonth(m.month)}
                        className={`flex-1 text-center text-[11px] truncate cursor-pointer py-1 rounded transition-colors ${
                          isActive
                            ? 'font-bold text-sky-700 bg-sky-50'
                            : 'font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                        }`}
                        title={m.month}
                      >
                        {m.month}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              /* Trend Line & Area SVG View */
              <div className="overflow-x-auto">
                <div className="min-w-[460px] relative">
                  <svg
                    viewBox={`0 0 ${trendGeometry.W} ${trendGeometry.H}`}
                    className="w-full h-56 overflow-visible"
                  >
                    <defs>
                      <linearGradient
                        id="trendAreaGrad"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="0%"
                          stopColor={
                            chartMetric === 'days' ? '#059669' : '#E11D48'
                          }
                          stopOpacity="0.22"
                        />
                        <stop
                          offset="100%"
                          stopColor={
                            chartMetric === 'days' ? '#059669' : '#E11D48'
                          }
                          stopOpacity="0.0"
                        />
                      </linearGradient>
                    </defs>

                    {[0.25, 0.5, 0.75, 1].map((ratio) => {
                      const y =
                        24 +
                        (trendGeometry.H - 40) * (1 - ratio);
                      return (
                        <line
                          key={ratio}
                          x1={24}
                          x2={trendGeometry.W - 24}
                          y1={y}
                          y2={y}
                          stroke="#F1F5F9"
                          strokeDasharray="4 4"
                        />
                      );
                    })}

                    {trendGeometry.areaPath && (
                      <path
                        d={trendGeometry.areaPath}
                        fill="url(#trendAreaGrad)"
                      />
                    )}
                    {trendGeometry.linePath && (
                      <path
                        d={trendGeometry.linePath}
                        fill="none"
                        stroke={chartMetric === 'days' ? '#059669' : '#E11D48'}
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}

                    {trendGeometry.points.map((pt) => {
                      const isActive = filters.month === pt.monthData.month;
                      const isHovered = hoveredMonth === pt.monthData.month;
                      return (
                        <g
                          key={pt.monthData.month}
                          className="cursor-pointer"
                          onMouseEnter={() =>
                            setHoveredMonth(pt.monthData.month)
                          }
                          onMouseLeave={() => setHoveredMonth(null)}
                          onClick={() => onToggleMonth(pt.monthData.month)}
                        >
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r={isActive || isHovered ? 7 : 4.5}
                            fill="#FFFFFF"
                            stroke={
                              isActive
                                ? '#0284C7'
                                : chartMetric === 'days'
                                ? '#059669'
                                : '#E11D48'
                            }
                            strokeWidth={isActive ? 3 : 2.5}
                          />
                          <text
                            x={pt.x}
                            y={pt.y - 12}
                            textAnchor="middle"
                            className="fill-slate-700 text-[11px] font-mono font-semibold"
                          >
                            {pt.val}
                          </text>
                        </g>
                      );
                    })}
                  </svg>

                  <div className="flex items-center justify-between px-4 pt-1 border-t border-slate-200">
                    {monthlyData.map((m) => {
                      const isActive = filters.month === m.month;
                      return (
                        <button
                          key={`trend-lbl-${m.month}`}
                          type="button"
                          onClick={() => onToggleMonth(m.month)}
                          className={`text-[11px] px-2 py-1 rounded cursor-pointer transition-colors ${
                            isActive
                              ? 'font-bold text-sky-700 bg-sky-50'
                              : 'font-medium text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {m.month}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Legend */}
          <div className="pt-4 mt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-5">
              {chartMetric === 'days' ? (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" />
                    On Time
                  </span>
                  {chartStyle === 'bar' && (
                    <>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 inline-block" />
                        Late in
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-xs bg-rose-500 inline-block" />
                        Early out
                      </span>
                    </>
                  )}
                </>
              ) : (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 inline-block" />
                    Missing hours Late in
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-rose-500 inline-block" />
                    Missing hours Early out
                  </span>
                </>
              )}
            </div>
            {filters.month !== 'all' && (
              <button
                type="button"
                onClick={() => onToggleMonth(filters.month)}
                className="text-xs font-semibold text-sky-700 hover:underline cursor-pointer"
              >
                Tampilkan Semua Bulan
              </button>
            )}
          </div>
        </div>

        {/* Chart 2: Discipline Composition Donut (4 cols) */}
        <div className="xl:col-span-4 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div className="pb-4 border-b border-slate-100">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Komposisi Kedisiplinan
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Arahkan ke segmen atau klik untuk menyaring tabel
            </p>
          </div>

          <div className="py-5 flex flex-col items-center justify-center">
            <div className="relative w-44 h-44">
              <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke="#F1F5F9"
                  strokeWidth="16"
                />
                {composition.total > 0 && (
                  <>
                    <circle
                      cx="70"
                      cy="70"
                      r={radius}
                      fill="none"
                      stroke="#059669"
                      strokeWidth={hoveredSlice === 'onTime' ? '20' : '16'}
                      strokeDasharray={`${onTimeLen} ${circumference}`}
                      strokeDashoffset={0}
                      className="transition-all duration-200 cursor-pointer"
                      onMouseEnter={() => setHoveredSlice('onTime')}
                      onMouseLeave={() => setHoveredSlice(null)}
                      onClick={() =>
                        onSelectDiscipline(
                          filters.discipline === 'perfect' ? 'all' : 'perfect'
                        )
                      }
                    />
                    {lateLen > 0 && (
                      <circle
                        cx="70"
                        cy="70"
                        r={radius}
                        fill="none"
                        stroke="#F59E0B"
                        strokeWidth={hoveredSlice === 'lateIn' ? '20' : '16'}
                        strokeDasharray={`${lateLen} ${circumference}`}
                        strokeDashoffset={-onTimeLen}
                        className="transition-all duration-200 cursor-pointer"
                        onMouseEnter={() => setHoveredSlice('lateIn')}
                        onMouseLeave={() => setHoveredSlice(null)}
                        onClick={() =>
                          onSelectDiscipline(
                            filters.discipline === 'has-issues'
                              ? 'all'
                              : 'has-issues'
                          )
                        }
                      />
                    )}
                    {earlyLen > 0 && (
                      <circle
                        cx="70"
                        cy="70"
                        r={radius}
                        fill="none"
                        stroke="#E11D48"
                        strokeWidth={hoveredSlice === 'earlyOut' ? '20' : '16'}
                        strokeDasharray={`${earlyLen} ${circumference}`}
                        strokeDashoffset={-(onTimeLen + lateLen)}
                        className="transition-all duration-200 cursor-pointer"
                        onMouseEnter={() => setHoveredSlice('earlyOut')}
                        onMouseLeave={() => setHoveredSlice(null)}
                        onClick={() =>
                          onSelectDiscipline(
                            filters.discipline === 'has-issues'
                              ? 'all'
                              : 'has-issues'
                          )
                        }
                      />
                    )}
                  </>
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
                <span
                  className={`font-display text-2xl font-bold tabular-nums transition-colors ${centerReadout.color}`}
                >
                  {centerReadout.pct}
                </span>
                <span className="text-[11px] text-slate-500 mt-0.5 truncate max-w-full">
                  {centerReadout.label}
                </span>
              </div>
            </div>
          </div>

          {/* Interactive Breakdown Rows */}
          <div className="space-y-1.5 pt-3 border-t border-slate-100 text-xs tabular-nums">
            <button
              type="button"
              onMouseEnter={() => setHoveredSlice('onTime')}
              onMouseLeave={() => setHoveredSlice(null)}
              onClick={() =>
                onSelectDiscipline(
                  filters.discipline === 'perfect' ? 'all' : 'perfect'
                )
              }
              className={`w-full px-2.5 py-2 rounded-lg flex items-center justify-between cursor-pointer transition-colors ${
                filters.discipline === 'perfect'
                  ? 'bg-emerald-50 text-emerald-900 font-semibold'
                  : 'hover:bg-slate-50 text-slate-700'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" />
                On Time
              </span>
              <span className="font-mono">
                {composition.onTime.toLocaleString('id-ID')} (
                {composition.onTimePct.toFixed(1)}%)
              </span>
            </button>

            <button
              type="button"
              onMouseEnter={() => setHoveredSlice('lateIn')}
              onMouseLeave={() => setHoveredSlice(null)}
              onClick={() =>
                onSelectDiscipline(
                  filters.discipline === 'has-issues' ? 'all' : 'has-issues'
                )
              }
              className={`w-full px-2.5 py-2 rounded-lg flex items-center justify-between cursor-pointer transition-colors ${
                filters.discipline === 'has-issues'
                  ? 'bg-amber-50 text-amber-900 font-semibold'
                  : 'hover:bg-slate-50 text-slate-700'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" />
                Late in
              </span>
              <span className="font-mono">
                {composition.lateIn.toLocaleString('id-ID')} (
                {composition.latePct.toFixed(1)}%)
              </span>
            </button>

            <button
              type="button"
              onMouseEnter={() => setHoveredSlice('earlyOut')}
              onMouseLeave={() => setHoveredSlice(null)}
              onClick={() =>
                onSelectDiscipline(
                  filters.discipline === 'has-issues' ? 'all' : 'has-issues'
                )
              }
              className={`w-full px-2.5 py-2 rounded-lg flex items-center justify-between cursor-pointer transition-colors ${
                filters.discipline === 'has-issues'
                  ? 'bg-rose-50 text-rose-900 font-semibold'
                  : 'hover:bg-slate-50 text-slate-700'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-xs bg-rose-500" />
                Early out
              </span>
              <span className="font-mono">
                {composition.earlyOut.toLocaleString('id-ID')} (
                {composition.earlyPct.toFixed(1)}%)
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Chart 3: Category (Kode Divisi) & Shift Performance Comparison Infographic */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">
              {groupMode === 'category'
                ? 'Performa Kedisiplinan per Kategori (Kode Divisi)'
                : 'Performa Kedisiplinan per Shift'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {groupMode === 'category'
                ? 'Klik baris kategori untuk memfilter seluruh data dashboard'
                : 'Klik baris shift untuk memfokuskan analisis pada jadwal kerja tertentu'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setGroupMode('category')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  groupMode === 'category'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Per Kategori
              </button>
              <button
                type="button"
                onClick={() => setGroupMode('shift')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  groupMode === 'shift'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Per Shift
              </button>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setShiftMetric('rate')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  shiftMetric === 'rate'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Rate %
              </button>
              <button
                type="button"
                onClick={() => setShiftMetric('days')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  shiftMetric === 'days'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Hari On Time
              </button>
              <button
                type="button"
                onClick={() => setShiftMetric('hours')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  shiftMetric === 'hours'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Jam Hilang
              </button>
            </div>

            {groupMode === 'category' && filters.category !== 'all' && (
              <button
                type="button"
                onClick={() => onToggleCategory(filters.category)}
                className="text-xs font-semibold text-sky-700 hover:underline cursor-pointer"
              >
                Reset Filter Kategori
              </button>
            )}

            {groupMode === 'shift' && filters.shift !== 'all' && (
              <button
                type="button"
                onClick={() => onToggleShift(filters.shift)}
                className="text-xs font-semibold text-sky-700 hover:underline cursor-pointer"
              >
                Reset Filter Shift
              </button>
            )}
          </div>
        </div>

        {activeGroupList.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">
            Tidak ada data untuk ditampilkan.
          </div>
        ) : groupMode === 'category' ? (
          <div className="divide-y divide-slate-100 mt-2">
            {categoryChartData.map((c) => {
              const total = c.onTime + c.lateIn + c.earlyOut;
              const rate = total > 0 ? (c.onTime / total) * 100 : 0;
              const isSelected = filters.category === c.label;
              const isDimmed =
                filters.category !== 'all' && filters.category !== c.label;

              const barPct =
                shiftMetric === 'rate'
                  ? rate
                  : shiftMetric === 'days'
                  ? (c.onTime / maxShiftDays) * 100
                  : (c.missingHours / maxShiftHours) * 100;

              const barColor =
                shiftMetric === 'hours'
                  ? c.missingHours === 0
                    ? 'bg-emerald-500'
                    : 'bg-rose-500'
                  : shiftMetric === 'days'
                  ? 'bg-sky-600'
                  : rate >= 95
                  ? 'bg-emerald-600'
                  : rate >= 85
                  ? 'bg-amber-500'
                  : 'bg-rose-500';

              const rightValue =
                shiftMetric === 'rate'
                  ? `${rate.toFixed(1)}%`
                  : shiftMetric === 'days'
                  ? `${c.onTime} hr`
                  : `${c.missingHours} j`;

              return (
                <button
                  key={c.label}
                  type="button"
                  onClick={() => onToggleCategory(c.label)}
                  className={`w-full py-3.5 px-3 -mx-3 rounded-lg text-left transition-all cursor-pointer grid grid-cols-1 md:grid-cols-12 items-center gap-3 ${
                    isSelected
                      ? 'bg-sky-50'
                      : isDimmed
                      ? 'opacity-45 hover:opacity-85 hover:bg-slate-50'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="md:col-span-4 min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {c.label}
                    </div>
                    <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                      {c.employeeCount} karyawan · {c.records} baris data · On Time {c.onTime} hr
                    </div>
                  </div>

                  <div className="md:col-span-5 flex items-center gap-3">
                    <div className="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                        style={{ width: `${Math.max(barPct, 2)}%` }}
                      />
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-900 w-14 text-right tabular-nums">
                      {rightValue}
                    </span>
                  </div>

                  <div className="md:col-span-3 flex items-center md:justify-end gap-4 text-xs tabular-nums">
                    <span className="text-slate-600">
                      Late{' '}
                      <strong className="font-mono text-slate-900">
                        {c.lateIn}
                      </strong>
                    </span>
                    <span className="text-slate-600">
                      Early{' '}
                      <strong className="font-mono text-slate-900">
                        {c.earlyOut}
                      </strong>
                    </span>
                    <span className="text-slate-600">
                      Hilang{' '}
                      <strong className="font-mono text-rose-700">
                        {c.missingHours}j
                      </strong>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 mt-2">
            {shiftData.map((s) => {
              const total = s.onTime + s.lateIn + s.earlyOut;
              const rate = total > 0 ? (s.onTime / total) * 100 : 0;
              const isSelected = filters.shift === s.shift;
              const isDimmed =
                filters.shift !== 'all' && filters.shift !== s.shift;

              const barPct =
                shiftMetric === 'rate'
                  ? rate
                  : shiftMetric === 'days'
                  ? (s.onTime / maxShiftDays) * 100
                  : (s.missingHours / maxShiftHours) * 100;

              const barColor =
                shiftMetric === 'hours'
                  ? s.missingHours === 0
                    ? 'bg-emerald-500'
                    : 'bg-rose-500'
                  : shiftMetric === 'days'
                  ? 'bg-sky-600'
                  : rate >= 95
                  ? 'bg-emerald-600'
                  : rate >= 85
                  ? 'bg-amber-500'
                  : 'bg-rose-500';

              const rightValue =
                shiftMetric === 'rate'
                  ? `${rate.toFixed(1)}%`
                  : shiftMetric === 'days'
                  ? `${s.onTime} hr`
                  : `${s.missingHours} j`;

              return (
                <button
                  key={s.shift}
                  type="button"
                  onClick={() => onToggleShift(s.shift)}
                  className={`w-full py-3.5 px-3 -mx-3 rounded-lg text-left transition-all cursor-pointer grid grid-cols-1 md:grid-cols-12 items-center gap-3 ${
                    isSelected
                      ? 'bg-sky-50'
                      : isDimmed
                      ? 'opacity-45 hover:opacity-85 hover:bg-slate-50'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="md:col-span-4 min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {s.shift}
                    </div>
                    <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                      {s.category} · {s.records} baris data · On Time {s.onTime} hr
                    </div>
                  </div>

                  <div className="md:col-span-5 flex items-center gap-3">
                    <div className="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                        style={{ width: `${Math.max(barPct, 2)}%` }}
                      />
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-900 w-14 text-right tabular-nums">
                      {rightValue}
                    </span>
                  </div>

                  <div className="md:col-span-3 flex items-center md:justify-end gap-4 text-xs tabular-nums">
                    <span className="text-slate-600">
                      Late{' '}
                      <strong className="font-mono text-slate-900">
                        {s.lateIn}
                      </strong>
                    </span>
                    <span className="text-slate-600">
                      Early{' '}
                      <strong className="font-mono text-slate-900">
                        {s.earlyOut}
                      </strong>
                    </span>
                    <span className="text-slate-600">
                      Hilang{' '}
                      <strong className="font-mono text-rose-700">
                        {s.missingHours}j
                      </strong>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
