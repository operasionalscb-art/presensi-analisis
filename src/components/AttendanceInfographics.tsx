import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Eye } from 'lucide-react';
import type { AttendanceRecord, ShiftCategory } from '../types/attendance';
import { getOrderedCategories } from '../utils/attendanceParser';

interface AttendanceInfographicsProps {
  allRecords: AttendanceRecord[];
  categoryBaseRecords: AttendanceRecord[];
  records: AttendanceRecord[];
  selectedCategory: 'all' | ShiftCategory;
  onSelectCategory: (cat: 'all' | ShiftCategory) => void;
  onSelectEmployee: (employeeId: string) => void;
  onInspectEmployee: (employeeId: string) => void;
  selectedEmployeeId: string | null;
}

function useAnimatedNumber(target: number, durationMs = 260): number {
  const [display, setDisplay] = useState(target);
  const currentRef = useRef(target);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      currentRef.current = target;
      setDisplay(target);
      return;
    }

    const startVal = currentRef.current;
    const diff = target - startVal;
    if (Math.abs(diff) < 0.01) {
      currentRef.current = target;
      setDisplay(target);
      return;
    }

    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = startVal + diff * eased;
      currentRef.current = next;
      setDisplay(next);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        currentRef.current = target;
        setDisplay(target);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, durationMs]);

  return display;
}

export const AttendanceInfographics: React.FC<AttendanceInfographicsProps> = ({
  allRecords,
  categoryBaseRecords,
  records,
  selectedCategory,
  onSelectCategory,
  onSelectEmployee,
  onInspectEmployee,
  selectedEmployeeId,
}) => {
  const overallRate = useMemo(() => {
    let onTime = 0;
    let total = 0;
    allRecords.forEach((r) => {
      onTime += r.onTime;
      total += r.onTime + r.lateIn + r.earlyOut;
    });
    return total > 0 ? (onTime / total) * 100 : 0;
  }, [allRecords]);

  // Dynamic Category Breakdown (Kode Divisi / Shift)
  const orderedCategories = useMemo(
    () => getOrderedCategories(allRecords),
    [allRecords]
  );

  const categoryStats = useMemo(() => {
    return orderedCategories.map((cat, idx) => {
      const catRows = categoryBaseRecords.filter((r) => r.category === cat);
      const empSet = new Set<string>();
      const shiftSet = new Set<string>();
      const divSet = new Set<string>();
      let sheetMatchedRows = 0;
      let onTime = 0;
      let lateIn = 0;
      let earlyOut = 0;
      let missingHours = 0;

      catRows.forEach((r) => {
        empSet.add(r.employeeId || r.employeeName);
        shiftSet.add(r.shift);
        if (r.divisionCode) divSet.add(r.divisionCode);
        if (
          r.categorySource === 'sheet-directory' ||
          r.categorySource === 'sheet1-divisi'
        ) {
          sheetMatchedRows += 1;
        }
        onTime += r.onTime;
        lateIn += r.lateIn;
        earlyOut += r.earlyOut;
        missingHours += r.missingHoursLateIn + r.missingHoursEarlyOut;
      });

      const total = onTime + lateIn + earlyOut;
      const rate = total > 0 ? (onTime / total) * 100 : 0;

      return {
        index: idx + 1,
        category: cat,
        employees: empSet.size,
        shifts: Array.from(shiftSet),
        divisions: Array.from(divSet),
        sheetMatchedRows,
        rowsCount: catRows.length,
        onTime,
        lateIn,
        earlyOut,
        missingHours,
        rate,
      };
    });
  }, [orderedCategories, categoryBaseRecords]);

  const summary = useMemo(() => {
    let totalOnTime = 0;
    let totalLateIn = 0;
    let totalEarlyOut = 0;
    let totalMissingLate = 0;
    let totalMissingEarly = 0;

    const uniqueEmployees = new Set<string>();
    const uniqueMonths = new Set<string>();
    const employeeMap = new Map<
      string,
      {
        employeeId: string;
        employeeName: string;
        category: ShiftCategory;
        jobTitle?: string;
        shift: string;
        onTime: number;
        lateIn: number;
        earlyOut: number;
        missingHours: number;
        months: number;
      }
    >();

    records.forEach((r) => {
      totalOnTime += r.onTime;
      totalLateIn += r.lateIn;
      totalEarlyOut += r.earlyOut;
      totalMissingLate += r.missingHoursLateIn;
      totalMissingEarly += r.missingHoursEarlyOut;
      uniqueEmployees.add(r.employeeId || r.employeeName);
      uniqueMonths.add(r.attendanceMonth);

      const empKey = r.employeeId || r.employeeName;
      const existing = employeeMap.get(empKey) ?? {
        employeeId: r.employeeId,
        employeeName: r.employeeName,
        category: r.category,
        jobTitle: r.jobTitle,
        shift: r.shift,
        onTime: 0,
        lateIn: 0,
        earlyOut: 0,
        missingHours: 0,
        months: 0,
      };
      existing.onTime += r.onTime;
      existing.lateIn += r.lateIn;
      existing.earlyOut += r.earlyOut;
      existing.missingHours += r.missingHoursLateIn + r.missingHoursEarlyOut;
      existing.months += 1;
      employeeMap.set(empKey, existing);
    });

    const totalEvents = totalOnTime + totalLateIn + totalEarlyOut;
    const onTimeRate = totalEvents > 0 ? (totalOnTime / totalEvents) * 100 : 0;
    const lateRate = totalEvents > 0 ? (totalLateIn / totalEvents) * 100 : 0;
    const earlyRate = totalEvents > 0 ? (totalEarlyOut / totalEvents) * 100 : 0;
    const totalMissingHours = totalMissingLate + totalMissingEarly;
    const avgOnTimePerRecord =
      records.length > 0 ? totalOnTime / records.length : 0;

    const allEmployees = Array.from(employeeMap.values());
    const topConsistent = [...allEmployees]
      .filter((e) => e.onTime > 0)
      .sort((a, b) => {
        const scoreA = a.onTime - a.missingHours * 2 - (a.lateIn + a.earlyOut);
        const scoreB = b.onTime - b.missingHours * 2 - (b.lateIn + b.earlyOut);
        return scoreB - scoreA;
      })
      .slice(0, 5);

    const needsAttention = [...allEmployees]
      .filter((e) => e.lateIn > 0 || e.earlyOut > 0 || e.missingHours > 0)
      .sort((a, b) => {
        const issueA = a.missingHours * 3 + a.lateIn + a.earlyOut;
        const issueB = b.missingHours * 3 + b.lateIn + b.earlyOut;
        return issueB - issueA;
      })
      .slice(0, 5);

    return {
      totalOnTime,
      totalLateIn,
      totalEarlyOut,
      totalEvents,
      totalMissingLate,
      totalMissingEarly,
      totalMissingHours,
      onTimeRate,
      lateRate,
      earlyRate,
      avgOnTimePerRecord,
      employeeCount: uniqueEmployees.size,
      monthCount: uniqueMonths.size,
      topConsistent,
      needsAttention,
    };
  }, [records]);

  const animRate = useAnimatedNumber(summary.onTimeRate);
  const animOnTime = useAnimatedNumber(summary.totalOnTime);
  const animMissing = useAnimatedNumber(summary.totalMissingHours);

  const isFiltered = records.length !== allRecords.length;
  const rateDelta = summary.onTimeRate - overallRate;

  return (
    <div className="space-y-6 animate-panel-enter">
      {/* 4-Column KPI Infographic Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: On-Time Rate */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4 transition-colors hover:border-slate-300">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              Tingkat Tepat Waktu
            </span>
            <span className="text-xs text-slate-400 tabular-nums">
              {summary.employeeCount} karyawan
            </span>
          </div>
          <div>
            <div className="font-display text-3xl font-bold text-slate-900 tabular-nums tracking-tight">
              {animRate.toFixed(1)}%
            </div>
            <div className="text-xs text-slate-500 mt-1 tabular-nums">
              {isFiltered ? (
                <span
                  className={
                    rateDelta >= 0
                      ? 'text-emerald-700 font-medium'
                      : 'text-rose-700 font-medium'
                  }
                >
                  {rateDelta >= 0 ? '+' : ''}
                  {rateDelta.toFixed(1)}% vs rata-rata total ({overallRate.toFixed(1)}%)
                </span>
              ) : (
                <span>
                  {summary.totalOnTime.toLocaleString('id-ID')} dari{' '}
                  {summary.totalEvents.toLocaleString('id-ID')} presensi
                </span>
              )}
            </div>
          </div>
          <div className="space-y-1.5">
            <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden flex">
              <div
                className="bg-emerald-600 h-full transition-all duration-300"
                style={{ width: `${summary.onTimeRate}%` }}
                title={`On Time: ${summary.onTimeRate.toFixed(1)}%`}
              />
              <div
                className="bg-amber-500 h-full transition-all duration-300"
                style={{ width: `${summary.lateRate}%` }}
                title={`Late in: ${summary.lateRate.toFixed(1)}%`}
              />
              <div
                className="bg-rose-500 h-full transition-all duration-300"
                style={{ width: `${summary.earlyRate}%` }}
                title={`Early out: ${summary.earlyRate.toFixed(1)}%`}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
              <span>Tepat waktu {summary.onTimeRate.toFixed(1)}%</span>
              <span>
                Deviasi {(summary.lateRate + summary.earlyRate).toFixed(1)}%
              </span>
            </div>
          </div>
        </div>

        {/* Card 2: Total On Time */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4 transition-colors hover:border-slate-300">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              Total Kehadiran On Time
            </span>
            <span className="text-xs text-slate-400 tabular-nums">
              {summary.monthCount} bulan
            </span>
          </div>
          <div>
            <div className="font-display text-3xl font-bold text-emerald-700 tabular-nums tracking-tight">
              {Math.round(animOnTime).toLocaleString('id-ID')}
              <span className="text-sm font-medium text-slate-500 ml-1.5">
                hari
              </span>
            </div>
            <div className="text-xs text-slate-500 mt-1 tabular-nums">
              Rata-rata {summary.avgOnTimePerRecord.toFixed(1)} hari / baris data
            </div>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 tabular-nums">
            <span>Baris terfilter</span>
            <span className="font-mono font-medium text-slate-800">
              {records.length.toLocaleString('id-ID')} data
            </span>
          </div>
        </div>

        {/* Card 3: Late In & Early Out */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4 transition-colors hover:border-slate-300">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              Terlambat & Pulang Cepat
            </span>
            <span className="text-xs text-slate-400">Frekuensi</span>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="font-display text-2xl font-bold text-amber-700 tabular-nums">
                {summary.totalLateIn.toLocaleString('id-ID')}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">Late in (hari)</div>
            </div>
            <div className="border-l border-slate-100 pl-4">
              <div className="font-display text-2xl font-bold text-rose-700 tabular-nums">
                {summary.totalEarlyOut.toLocaleString('id-ID')}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">Early out (hari)</div>
            </div>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 tabular-nums">
            <span>Total deviasi presensi</span>
            <span className="font-mono font-medium text-slate-800">
              {(summary.totalLateIn + summary.totalEarlyOut).toLocaleString('id-ID')} kali
            </span>
          </div>
        </div>

        {/* Card 4: Missing Hours */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4 transition-colors hover:border-slate-300">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              Total Jam Hilang (Missing Hours)
            </span>
            <span className="text-xs text-slate-400">Akumulasi</span>
          </div>
          <div>
            <div className="font-display text-3xl font-bold text-slate-900 tabular-nums tracking-tight">
              {animMissing.toLocaleString('id-ID', {
                maximumFractionDigits: 1,
              })}
              <span className="text-sm font-medium text-slate-500 ml-1.5">
                jam
              </span>
            </div>
            <div className="text-xs text-slate-500 mt-1 tabular-nums">
              Late in {summary.totalMissingLate.toLocaleString('id-ID')} jam ·
              Early out {summary.totalMissingEarly.toLocaleString('id-ID')} jam
            </div>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 tabular-nums">
            <span>Dominasi jam hilang</span>
            <span className="font-medium text-slate-800">
              {summary.totalMissingHours === 0
                ? 'Nihil (0 jam)'
                : summary.totalMissingEarly >= summary.totalMissingLate
                ? 'Pulang Cepat'
                : 'Terlambat Masuk'}
            </span>
          </div>
        </div>
      </div>

      {/* Dynamic Category (Kode Divisi) Comparison Infographic Strip */}
      {categoryStats.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <h3 className="font-display text-xs font-semibold text-slate-600">
              Ringkasan Per Kategori ({categoryStats.length} kategori aktif)
            </h3>
            {selectedCategory !== 'all' && (
              <button
                type="button"
                onClick={() => onSelectCategory('all')}
                className="text-xs font-semibold text-sky-700 hover:underline cursor-pointer"
              >
                Tampilkan Semua Kategori
              </button>
            )}
          </div>
          <div
            className={`grid grid-cols-1 sm:grid-cols-2 ${
              categoryStats.length <= 3
                ? 'lg:grid-cols-3'
                : 'lg:grid-cols-3 xl:grid-cols-4'
            } gap-4`}
          >
            {categoryStats.map((cat) => {
              const isSelected = selectedCategory === cat.category;
              const isDimmed =
                selectedCategory !== 'all' && selectedCategory !== cat.category;

              return (
                <button
                  key={cat.category}
                  type="button"
                  onClick={() =>
                    onSelectCategory(isSelected ? 'all' : cat.category)
                  }
                  className={`bg-white border rounded-xl p-5 text-left transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                    isSelected
                      ? 'border-sky-600 ring-2 ring-sky-600/20'
                      : isDimmed
                      ? 'border-slate-200 opacity-55 hover:opacity-100'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-500 truncate">
                        Kategori {String(cat.index).padStart(2, '0')}
                        {cat.sheetMatchedRows > 0
                          ? ' · Kolom DIVISI'
                          : cat.category === 'Lainnya'
                          ? ' · Divisi Kosong'
                          : ''}
                      </div>
                      <div className="font-display text-base font-bold text-slate-900 mt-0.5 truncate" title={cat.category}>
                        {cat.category}
                      </div>
                    </div>
                    <div className="font-display text-xl font-bold text-slate-900 tabular-nums shrink-0">
                      {cat.rate.toFixed(1)}%
                    </div>
                  </div>

                  <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        cat.rate >= 95
                          ? 'bg-emerald-600'
                          : cat.rate >= 85
                          ? 'bg-amber-500'
                          : 'bg-rose-500'
                      }`}
                      style={{ width: `${cat.rate}%` }}
                    />
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 tabular-nums">
                    <span>
                      {cat.employees} karyawan · {cat.onTime} hr on time
                    </span>
                    <span className="font-mono text-rose-700 font-medium">
                      {cat.missingHours}j hilang
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Infographic Sorotan Karyawan */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Top Consistent Employees */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-100">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Sorotan Kedisiplinan Tertinggi
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Klik nama untuk memfilter tabel atau ikon mata untuk detail bulanan
              </p>
            </div>
            <span className="text-xs text-slate-400 whitespace-nowrap">
              Top {summary.topConsistent.length}
            </span>
          </div>

          {summary.topConsistent.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              Belum ada data kehadiran pada filter saat ini.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 mt-1">
              {summary.topConsistent.map((emp, idx) => {
                const isSelected = selectedEmployeeId === emp.employeeId;
                const maxOnTime = summary.topConsistent[0]?.onTime || 1;
                const barWidth = Math.max(
                  8,
                  Math.round((emp.onTime / maxOnTime) * 100)
                );
                return (
                  <div
                    key={`${emp.employeeId}-${emp.employeeName}`}
                    className={`py-2.5 px-2 -mx-2 rounded-lg flex items-center justify-between gap-3 transition-colors ${
                      isSelected ? 'bg-sky-50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectEmployee(emp.employeeId)}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-xs text-slate-400 w-5 shrink-0 tabular-nums">
                          0{idx + 1}
                        </span>
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {emp.employeeName}
                        </span>
                        <span className="font-mono text-xs text-slate-400 shrink-0">
                          {emp.employeeId}
                        </span>
                      </div>
                      <div className="mt-1.5 pl-7 flex items-center gap-3">
                        <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                            style={{ width: `${barWidth}%` }}
                          />
                        </div>
                        <span className="text-[11px] text-slate-500 truncate max-w-[190px]">
                          {emp.category} · {emp.jobTitle || emp.shift}
                        </span>
                      </div>
                    </button>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right tabular-nums">
                        <div className="font-mono text-sm font-semibold text-emerald-700">
                          {emp.onTime} hr
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {emp.missingHours}j hilang
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onInspectEmployee(emp.employeeId)}
                        title="Lihat detail bulanan"
                        aria-label={`Lihat detail ${emp.employeeName}`}
                        className="p-2 text-slate-400 hover:text-sky-700 hover:bg-sky-50 rounded-lg transition-colors cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Employees Needing Attention */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-100">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Perlu Perhatian (Terlambat / Pulang Cepat)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Urutan berdasarkan akumulasi jam hilang dan frekuensi deviasi
              </p>
            </div>
            <span className="text-xs text-slate-400 whitespace-nowrap">
              {summary.needsAttention.length} karyawan
            </span>
          </div>

          {summary.needsAttention.length === 0 ? (
            <div className="py-8 text-center space-y-1">
              <div className="text-sm font-semibold text-emerald-700">
                100% Patuh pada Filter Saat Ini
              </div>
              <p className="text-xs text-slate-500">
                Tidak ada catatan keterlambatan, pulang cepat, atau jam hilang.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 mt-1">
              {summary.needsAttention.map((emp) => {
                const isSelected = selectedEmployeeId === emp.employeeId;
                return (
                  <div
                    key={`${emp.employeeId}-${emp.employeeName}`}
                    className={`py-2.5 px-2 -mx-2 rounded-lg flex items-center justify-between gap-3 transition-colors ${
                      isSelected ? 'bg-sky-50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectEmployee(emp.employeeId)}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {emp.employeeName}
                        </span>
                        <span className="font-mono text-xs text-slate-400 shrink-0">
                          {emp.employeeId}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 truncate">
                        {emp.category} · {emp.jobTitle || emp.shift} · Late in {emp.lateIn} · Early out {emp.earlyOut}
                      </div>
                    </button>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right tabular-nums">
                        <div className="font-mono text-sm font-semibold text-rose-700">
                          {emp.missingHours} jam
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {emp.onTime} hr on time
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onInspectEmployee(emp.employeeId)}
                        title="Lihat detail bulanan"
                        aria-label={`Lihat detail ${emp.employeeName}`}
                        className="p-2 text-slate-400 hover:text-sky-700 hover:bg-sky-50 rounded-lg transition-colors cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
