import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Search,
} from 'lucide-react';
import type { AttendanceRecord, FilterState } from '../types/attendance';
import {
  parseAttendanceMonthSortKey,
  sortMonthsChronologically,
} from '../utils/attendanceParser';

interface AttendanceTableProps {
  allRecords: AttendanceRecord[];
  filteredRecords: AttendanceRecord[];
  filters: FilterState;
  onFiltersChange: (next: FilterState) => void;
  onResetFilters: () => void;
  onInspectEmployee: (employeeId: string) => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
}

type SortField =
  | 'employeeName'
  | 'employeeId'
  | 'attendanceMonth'
  | 'category'
  | 'shift'
  | 'onTime'
  | 'lateIn'
  | 'earlyOut'
  | 'missingHoursLateIn'
  | 'missingHoursEarlyOut';

export const AttendanceTable: React.FC<AttendanceTableProps> = ({
  allRecords,
  filteredRecords,
  filters,
  onFiltersChange,
  onResetFilters,
  onInspectEmployee,
  searchInputRef,
}) => {
  const [sortField, setSortField] = useState<SortField>('onTime');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [density, setDensity] = useState<'comfortable' | 'compact'>('comfortable');
  const [pageSize, setPageSize] = useState<number>(25);
  const [page, setPage] = useState<number>(1);

  useEffect(() => {
    setPage(1);
  }, [filters, sortField, sortDir, pageSize]);

  const uniqueMonths = useMemo(() => {
    const set = new Set<string>();
    allRecords.forEach((r) => {
      if (r.attendanceMonth) set.add(r.attendanceMonth);
    });
    return sortMonthsChronologically(Array.from(set));
  }, [allRecords]);

  const uniqueShifts = useMemo(() => {
    const set = new Set<string>();
    allRecords.forEach((r) => {
      if (r.shift) set.add(r.shift);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [allRecords]);

  const sortedRecords = useMemo(() => {
    const copy = [...filteredRecords];
    copy.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'attendanceMonth') {
        cmp =
          parseAttendanceMonthSortKey(a.attendanceMonth) -
          parseAttendanceMonthSortKey(b.attendanceMonth);
      } else if (
        sortField === 'onTime' ||
        sortField === 'lateIn' ||
        sortField === 'earlyOut' ||
        sortField === 'missingHoursLateIn' ||
        sortField === 'missingHoursEarlyOut'
      ) {
        cmp = a[sortField] - b[sortField];
      } else {
        cmp = a[sortField].localeCompare(b[sortField]);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return copy;
  }, [filteredRecords, sortField, sortDir]);

  const totals = useMemo(() => {
    return sortedRecords.reduce(
      (acc, r) => {
        acc.onTime += r.onTime;
        acc.lateIn += r.lateIn;
        acc.earlyOut += r.earlyOut;
        acc.missingLate += r.missingHoursLateIn;
        acc.missingEarly += r.missingHoursEarlyOut;
        return acc;
      },
      { onTime: 0, lateIn: 0, earlyOut: 0, missingLate: 0, missingEarly: 0 }
    );
  }, [sortedRecords]);

  const totalPages =
    pageSize === 0 ? 1 : Math.max(1, Math.ceil(sortedRecords.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedRecords =
    pageSize === 0
      ? sortedRecords
      : sortedRecords.slice((safePage - 1) * pageSize, safePage * pageSize);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(
        field === 'employeeName' ||
          field === 'employeeId' ||
          field === 'shift'
          ? 'asc'
          : 'desc'
      );
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3.5 h-3.5 text-sky-600 shrink-0" />
    ) : (
      <ArrowDown className="w-3.5 h-3.5 text-sky-600 shrink-0" />
    );
  };

  const hasActiveFilter =
    filters.search.trim() !== '' ||
    filters.category !== 'all' ||
    filters.month !== 'all' ||
    filters.shift !== 'all' ||
    filters.discipline !== 'all' ||
    filters.selectedEmployeeId !== null;

  const rowHeightClass = density === 'compact' ? 'h-9' : 'h-11';
  const cellPadClass = density === 'compact' ? 'px-4 py-1.5' : 'px-4 py-2.5';

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden animate-panel-enter">
      {/* Header & Filter Controls */}
      <div className="p-5 border-b border-slate-200 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Data Lengkap Presensi Karyawan
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              Menampilkan {sortedRecords.length.toLocaleString('id-ID')} dari{' '}
              {allRecords.length.toLocaleString('id-ID')} baris · Klik baris untuk detail karyawan
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setDensity('comfortable')}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                  density === 'comfortable'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Nyaman
              </button>
              <button
                type="button"
                onClick={() => setDensity('compact')}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                  density === 'compact'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Padat
              </button>
            </div>

            {hasActiveFilter && (
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-sky-700 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Semua Filter
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          {/* Search */}
          <div className="lg:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              ref={searchInputRef}
              type="text"
              value={filters.search}
              onChange={(e) =>
                onFiltersChange({ ...filters, search: e.target.value })
              }
              placeholder="Cari nama, NIP/ID, jabatan, divisi, atau shift (tekan /)"
              className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-600"
            />
          </div>

          {/* Month Filter */}
          <div className="lg:col-span-3">
            <select
              value={filters.month}
              onChange={(e) =>
                onFiltersChange({ ...filters, month: e.target.value })
              }
              aria-label="Filter Attendance Month"
              className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-600"
            >
              <option value="all">Semua Bulan ({uniqueMonths.length})</option>
              {uniqueMonths.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          {/* Shift Filter */}
          <div className="lg:col-span-3">
            <select
              value={filters.shift}
              onChange={(e) =>
                onFiltersChange({ ...filters, shift: e.target.value })
              }
              aria-label="Filter Shift"
              className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-600"
            >
              <option value="all">Semua Shift ({uniqueShifts.length})</option>
              {uniqueShifts.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          {/* Discipline Segmented Control */}
          <div className="lg:col-span-2 flex items-center p-0.5 bg-slate-100 rounded-lg h-9">
            <button
              type="button"
              onClick={() =>
                onFiltersChange({ ...filters, discipline: 'all' })
              }
              className={`flex-1 h-full text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                filters.discipline === 'all'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua
            </button>
            <button
              type="button"
              onClick={() =>
                onFiltersChange({ ...filters, discipline: 'perfect' })
              }
              className={`flex-1 h-full text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                filters.discipline === 'perfect'
                  ? 'bg-white text-emerald-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tepat
            </button>
            <button
              type="button"
              onClick={() =>
                onFiltersChange({ ...filters, discipline: 'has-issues' })
              }
              className={`flex-1 h-full text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                filters.discipline === 'has-issues'
                  ? 'bg-white text-rose-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Deviasi
            </button>
          </div>
        </div>
      </div>

      {/* High-Density 9-Column Table with Sticky Header */}
      <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
        <table className="w-full text-left border-collapse">
          <thead className="sticky top-0 z-10 bg-slate-50 shadow-[0_1px_0_0_#e2e8f0]">
            <tr className="text-xs font-semibold text-slate-700">
              <th className="px-4 py-3 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSort('employeeName')}
                  className="inline-flex items-center gap-1.5 hover:text-slate-900 cursor-pointer"
                >
                  <span>Employee Name</span>
                  {renderSortIcon('employeeName')}
                </button>
              </th>
              <th className="px-4 py-3 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSort('employeeId')}
                  className="inline-flex items-center gap-1.5 hover:text-slate-900 cursor-pointer"
                >
                  <span>Employee ID</span>
                  {renderSortIcon('employeeId')}
                </button>
              </th>
              <th className="px-4 py-3 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSort('attendanceMonth')}
                  className="inline-flex items-center gap-1.5 hover:text-slate-900 cursor-pointer"
                >
                  <span>Attendance Month</span>
                  {renderSortIcon('attendanceMonth')}
                </button>
              </th>
              <th className="px-4 py-3 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSort('category')}
                  className="inline-flex items-center gap-1.5 hover:text-slate-900 cursor-pointer"
                >
                  <span>Kategori</span>
                  {renderSortIcon('category')}
                </button>
              </th>
              <th className="px-4 py-3 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSort('shift')}
                  className="inline-flex items-center gap-1.5 hover:text-slate-900 cursor-pointer"
                >
                  <span>Shift</span>
                  {renderSortIcon('shift')}
                </button>
              </th>
              <th className="px-4 py-3 text-right whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSort('onTime')}
                  className="inline-flex items-center justify-end gap-1.5 hover:text-slate-900 cursor-pointer"
                >
                  <span>On Time</span>
                  {renderSortIcon('onTime')}
                </button>
              </th>
              <th className="px-4 py-3 text-right whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSort('lateIn')}
                  className="inline-flex items-center justify-end gap-1.5 hover:text-slate-900 cursor-pointer"
                >
                  <span>Late in</span>
                  {renderSortIcon('lateIn')}
                </button>
              </th>
              <th className="px-4 py-3 text-right whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSort('earlyOut')}
                  className="inline-flex items-center justify-end gap-1.5 hover:text-slate-900 cursor-pointer"
                >
                  <span>Early out</span>
                  {renderSortIcon('earlyOut')}
                </button>
              </th>
              <th className="px-4 py-3 text-right whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSort('missingHoursLateIn')}
                  className="inline-flex items-center justify-end gap-1.5 hover:text-slate-900 cursor-pointer"
                >
                  <span>Missing hours Late in</span>
                  {renderSortIcon('missingHoursLateIn')}
                </button>
              </th>
              <th className="px-4 py-3 text-right whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSort('missingHoursEarlyOut')}
                  className="inline-flex items-center justify-end gap-1.5 hover:text-slate-900 cursor-pointer"
                >
                  <span>Missing hours Early out</span>
                  {renderSortIcon('missingHoursEarlyOut')}
                </button>
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 text-[13px] text-slate-700">
            {paginatedRecords.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-12 px-4 text-center">
                  <div className="text-sm font-semibold text-slate-800">
                    Tidak ada baris data yang cocok dengan filter
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Ubah kata kunci pencarian atau reset filter untuk melihat seluruh data.
                  </p>
                </td>
              </tr>
            ) : (
              paginatedRecords.map((row) => {
                const isSelected = filters.selectedEmployeeId === row.employeeId;
                const rowTotal = row.onTime + row.lateIn + row.earlyOut;
                const rowPct = rowTotal > 0 ? (row.onTime / rowTotal) * 100 : 100;
                return (
                  <tr
                    key={row.id}
                    onClick={() => onInspectEmployee(row.employeeId)}
                    className={`${rowHeightClass} transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-sky-50/80 hover:bg-sky-50'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <td
                      className={`${cellPadClass} font-medium text-slate-900 whitespace-nowrap`}
                    >
                      {row.employeeName}
                    </td>
                    <td
                      className={`${cellPadClass} font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums`}
                    >
                      {row.employeeId}
                    </td>
                    <td
                      className={`${cellPadClass} text-slate-700 whitespace-nowrap`}
                    >
                      {row.attendanceMonth}
                    </td>
                    <td
                      className={`${cellPadClass} text-xs text-slate-700 whitespace-nowrap`}
                    >
                      <div className="font-medium text-slate-800">{row.category}</div>
                      {((row.divisionCode && row.divisionCode !== row.category) || row.jobTitle) && (
                        <div
                          className="text-[11px] text-slate-500 truncate max-w-[210px]"
                          title={[
                            row.divisionCode !== row.category ? row.divisionCode : undefined,
                            row.jobTitle,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        >
                          {[
                            row.divisionCode !== row.category ? row.divisionCode : undefined,
                            row.jobTitle,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      )}
                    </td>
                    <td
                      className={`${cellPadClass} text-slate-600 whitespace-nowrap`}
                    >
                      {row.shift}
                    </td>
                    <td
                      className={`${cellPadClass} text-right font-mono font-semibold text-emerald-700 tabular-nums whitespace-nowrap`}
                    >
                      <div className="inline-flex items-center gap-2 justify-end">
                        <div
                          className="w-10 h-1.5 bg-slate-100 rounded-full overflow-hidden hidden sm:block"
                          title={`Kepatuhan baris: ${rowPct.toFixed(0)}%`}
                        >
                          <div
                            className="h-full bg-emerald-600 rounded-full"
                            style={{ width: `${rowPct}%` }}
                          />
                        </div>
                        <span>{row.onTime}</span>
                      </div>
                    </td>
                    <td
                      className={`${cellPadClass} text-right font-mono tabular-nums whitespace-nowrap ${
                        row.lateIn > 0
                          ? 'font-semibold text-amber-700'
                          : 'text-slate-400'
                      }`}
                    >
                      {row.lateIn}
                    </td>
                    <td
                      className={`${cellPadClass} text-right font-mono tabular-nums whitespace-nowrap ${
                        row.earlyOut > 0
                          ? 'font-semibold text-rose-700'
                          : 'text-slate-400'
                      }`}
                    >
                      {row.earlyOut}
                    </td>
                    <td
                      className={`${cellPadClass} text-right font-mono tabular-nums whitespace-nowrap ${
                        row.missingHoursLateIn > 0
                          ? 'font-semibold text-amber-700'
                          : 'text-slate-400'
                      }`}
                    >
                      {row.missingHoursLateIn}
                    </td>
                    <td
                      className={`${cellPadClass} text-right font-mono tabular-nums whitespace-nowrap ${
                        row.missingHoursEarlyOut > 0
                          ? 'font-semibold text-rose-700'
                          : 'text-slate-400'
                      }`}
                    >
                      {row.missingHoursEarlyOut}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>

          {sortedRecords.length > 0 && (
            <tfoot className="bg-slate-50 border-t border-slate-200 text-xs font-semibold text-slate-900 tabular-nums">
              <tr>
                <td colSpan={5} className="px-4 py-3 text-slate-600">
                  Total ({sortedRecords.length.toLocaleString('id-ID')} baris terfilter)
                </td>
                <td className="px-4 py-3 text-right font-mono text-emerald-700">
                  {totals.onTime.toLocaleString('id-ID')}
                </td>
                <td className="px-4 py-3 text-right font-mono text-amber-700">
                  {totals.lateIn.toLocaleString('id-ID')}
                </td>
                <td className="px-4 py-3 text-right font-mono text-rose-700">
                  {totals.earlyOut.toLocaleString('id-ID')}
                </td>
                <td className="px-4 py-3 text-right font-mono text-amber-700">
                  {totals.missingLate.toLocaleString('id-ID')}
                </td>
                <td className="px-4 py-3 text-right font-mono text-rose-700">
                  {totals.missingEarly.toLocaleString('id-ID')}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Pagination Footer */}
      {sortedRecords.length > 0 && (
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600 no-print">
          <div className="flex items-center gap-2">
            <span>Tampilkan</span>
            <select
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              aria-label="Jumlah baris per halaman"
              className="h-7 px-2 bg-white border border-slate-300 rounded-md text-xs focus:outline-none focus:border-sky-600"
            >
              <option value={15}>15 baris</option>
              <option value={25}>25 baris</option>
              <option value={50}>50 baris</option>
              <option value={0}>Semua baris</option>
            </select>
          </div>

          {pageSize > 0 && totalPages > 1 && (
            <div className="flex items-center gap-2 tabular-nums">
              <span>
                Halaman {safePage} dari {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                className="p-1.5 bg-white border border-slate-300 rounded-md hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                aria-label="Halaman sebelumnya"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
                className="p-1.5 bg-white border border-slate-300 rounded-md hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                aria-label="Halaman berikutnya"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
