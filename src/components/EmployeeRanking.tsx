import React, { useMemo, useState } from 'react';
import { Award, Download, Eye, Search } from 'lucide-react';
import type { AttendanceRecord, FilterState } from '../types/attendance';
import {
  computeEmployeeRankings,
  exportRankingsToXlsx,
} from '../utils/attendanceParser';

interface EmployeeRankingProps {
  records: AttendanceRecord[];
  filters: FilterState;
  onInspectEmployee: (employeeId: string) => void;
  onSelectEmployee: (employeeId: string) => void;
}

export const EmployeeRanking: React.FC<EmployeeRankingProps> = ({
  records,
  filters,
  onInspectEmployee,
  onSelectEmployee,
}) => {
  const [sortBy, setSortBy] = useState<'discipline' | 'onTime' | 'issues'>(
    'discipline'
  );
  const [searchQuery, setSearchQuery] = useState('');

  const rankings = useMemo(() => {
    const computed = computeEmployeeRankings(records, sortBy);
    const q = searchQuery.trim().toLowerCase();
    if (!q) return computed;
    return computed.filter(
      (r) =>
        r.employeeName.toLowerCase().includes(q) ||
        r.employeeId.toLowerCase().includes(q) ||
        r.shift.toLowerCase().includes(q) ||
        (r.divisionCode ?? '').toLowerCase().includes(q) ||
        (r.jobTitle ?? '').toLowerCase().includes(q)
    );
  }, [records, sortBy, searchQuery]);

  const topThree = rankings.slice(0, 3);

  const scopeLabel = [
    filters.category === 'all' ? 'Semua Kategori' : filters.category,
    filters.month === 'all' ? 'Semua Bulan' : filters.month,
  ].join(' · ');

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-6 animate-panel-enter">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <h3 className="font-display text-base font-semibold text-slate-900">
            Rangking Karyawan
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            Peringkat {rankings.length} karyawan · {scopeLabel}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setSortBy('discipline')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                sortBy === 'discipline'
                  ? 'bg-white text-slate-900 shadow-sm font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Kedisiplinan (%)
            </button>
            <button
              type="button"
              onClick={() => setSortBy('onTime')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                sortBy === 'onTime'
                  ? 'bg-white text-slate-900 shadow-sm font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              On Time Terbanyak
            </button>
            <button
              type="button"
              onClick={() => setSortBy('issues')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                sortBy === 'issues'
                  ? 'bg-white text-rose-700 shadow-sm font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Jam Hilang Terbanyak
            </button>
          </div>

          <button
            type="button"
            disabled={rankings.length === 0}
            onClick={() => exportRankingsToXlsx(rankings)}
            className="h-9 px-3.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 no-print"
          >
            <Download className="w-3.5 h-3.5" />
            Unduh Rangking (.xlsx)
          </button>
        </div>
      </div>

      {/* Top 3 Highlight Strip (only when not searching or when >= 1 item) */}
      {topThree.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {topThree.map((emp) => {
            const isIssueMode = sortBy === 'issues';
            return (
              <button
                key={`podium-${emp.employeeId}-${emp.employeeName}`}
                type="button"
                onClick={() => onInspectEmployee(emp.employeeId)}
                className="text-left border border-slate-200 rounded-xl p-4 hover:border-sky-300 hover:bg-slate-50/60 transition-colors cursor-pointer flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-sky-700 tabular-nums">
                        #{emp.rank}
                      </span>
                      <span className="text-xs text-slate-500 truncate">
                        {emp.category}
                      </span>
                    </div>
                    <div className="font-display text-sm font-bold text-slate-900 truncate mt-1">
                      {emp.employeeName}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                      <span className="font-mono">{emp.employeeId}</span> ·{' '}
                      {emp.jobTitle || emp.shift}
                    </div>
                  </div>
                  <Award
                    className={`w-5 h-5 shrink-0 ${
                      emp.rank === 1
                        ? 'text-amber-500'
                        : emp.rank === 2
                        ? 'text-slate-400'
                        : 'text-amber-700'
                    }`}
                  />
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs tabular-nums">
                  <div>
                    <span className="text-slate-500">On Time </span>
                    <strong className="font-mono text-emerald-700">
                      {emp.onTime} hr
                    </strong>
                  </div>
                  <div>
                    {isIssueMode ? (
                      <>
                        <span className="text-slate-500">Hilang </span>
                        <strong className="font-mono text-rose-700">
                          {emp.totalMissingHours} jam
                        </strong>
                      </>
                    ) : (
                      <>
                        <span className="text-slate-500">Rate </span>
                        <strong className="font-mono text-slate-900">
                          {emp.onTimeRate.toFixed(1)}%
                        </strong>
                      </>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Search within Ranking */}
      <div className="relative max-w-sm no-print">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Cari karyawan di daftar rangking..."
          className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-600"
        />
      </div>

      {/* Full Ranked Table */}
      <div className="overflow-x-auto border border-slate-200 rounded-lg max-h-[460px] overflow-y-auto">
        <table className="w-full text-left border-collapse">
          <thead className="sticky top-0 z-10 bg-slate-50 shadow-[0_1px_0_0_#e2e8f0]">
            <tr className="text-xs font-semibold text-slate-700">
              <th className="px-4 py-3 whitespace-nowrap">Rank</th>
              <th className="px-4 py-3 whitespace-nowrap">Employee Name</th>
              <th className="px-4 py-3 whitespace-nowrap">Employee ID</th>
              <th className="px-4 py-3 whitespace-nowrap">Kategori</th>
              <th className="px-4 py-3 whitespace-nowrap">Shift</th>
              <th className="px-4 py-3 text-right whitespace-nowrap">On Time</th>
              <th className="px-4 py-3 text-right whitespace-nowrap">Late / Early</th>
              <th className="px-4 py-3 text-right whitespace-nowrap">Missing Hours</th>
              <th className="px-4 py-3 text-right whitespace-nowrap">On-Time Rate</th>
              <th className="px-4 py-3 text-right whitespace-nowrap no-print">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-[13px] text-slate-700">
            {rankings.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-10 text-center text-xs text-slate-500">
                  Tidak ada karyawan yang sesuai dengan filter saat ini.
                </td>
              </tr>
            ) : (
              rankings.map((emp) => {
                const isSelected = filters.selectedEmployeeId === emp.employeeId;
                return (
                  <tr
                    key={`rank-${emp.employeeId}-${emp.employeeName}`}
                    className={`h-11 transition-colors ${
                      isSelected ? 'bg-sky-50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="px-4 py-2 font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap">
                      #{emp.rank}
                    </td>
                    <td className="px-4 py-2 font-medium text-slate-900 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onSelectEmployee(emp.employeeId)}
                        className="hover:text-sky-700 hover:underline text-left cursor-pointer"
                      >
                        {emp.employeeName}
                      </button>
                    </td>
                    <td className="px-4 py-2 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {emp.employeeId}
                    </td>
                    <td className="px-4 py-2 text-xs text-slate-700 whitespace-nowrap">
                      <div className="font-medium text-slate-800">{emp.category}</div>
                      {((emp.divisionCode && emp.divisionCode !== emp.category) || emp.jobTitle) && (
                        <div
                          className="text-[11px] text-slate-500 truncate max-w-[200px]"
                          title={[
                            emp.divisionCode !== emp.category ? emp.divisionCode : undefined,
                            emp.jobTitle,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        >
                          {[
                            emp.divisionCode !== emp.category ? emp.divisionCode : undefined,
                            emp.jobTitle,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-2 text-xs text-slate-500 whitespace-nowrap">
                      {emp.shift}
                    </td>
                    <td className="px-4 py-2 text-right font-mono font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                      {emp.onTime}
                    </td>
                    <td className="px-4 py-2 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      <span className={emp.lateIn > 0 ? 'text-amber-700 font-semibold' : 'text-slate-400'}>
                        {emp.lateIn}
                      </span>
                      <span className="text-slate-300 mx-1">/</span>
                      <span className={emp.earlyOut > 0 ? 'text-rose-700 font-semibold' : 'text-slate-400'}>
                        {emp.earlyOut}
                      </span>
                    </td>
                    <td
                      className={`px-4 py-2 text-right font-mono tabular-nums whitespace-nowrap ${
                        emp.totalMissingHours > 0
                          ? 'font-semibold text-rose-700'
                          : 'text-slate-400'
                      }`}
                    >
                      {emp.totalMissingHours} jam
                    </td>
                    <td className="px-4 py-2 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-2">
                        <div className="w-12 h-1.5 bg-slate-100 rounded-full overflow-hidden hidden sm:block">
                          <div
                            className={`h-full rounded-full ${
                              emp.onTimeRate >= 95
                                ? 'bg-emerald-600'
                                : emp.onTimeRate >= 85
                                ? 'bg-amber-500'
                                : 'bg-rose-500'
                            }`}
                            style={{ width: `${emp.onTimeRate}%` }}
                          />
                        </div>
                        <span>{emp.onTimeRate.toFixed(1)}%</span>
                      </div>
                    </td>
                    <td className="px-4 py-2 text-right whitespace-nowrap no-print">
                      <button
                        type="button"
                        onClick={() => onInspectEmployee(emp.employeeId)}
                        title="Lihat detail karyawan"
                        className="p-1.5 text-slate-400 hover:text-sky-700 hover:bg-sky-50 rounded-md transition-colors cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
