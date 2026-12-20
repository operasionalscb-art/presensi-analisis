import React, { useMemo } from 'react';
import { Calendar, RotateCcw } from 'lucide-react';
import type { AttendanceRecord, FilterState } from '../types/attendance';
import {
  getOrderedCategories,
  sortMonthsChronologically,
} from '../utils/attendanceParser';

interface GlobalFilterBarProps {
  allRecords: AttendanceRecord[];
  filters: FilterState;
  hasDirectorySource?: boolean;
  onFiltersChange: (next: FilterState) => void;
  onResetFilters: () => void;
}

export const GlobalFilterBar: React.FC<GlobalFilterBarProps> = ({
  allRecords,
  filters,
  hasDirectorySource = false,
  onFiltersChange,
  onResetFilters,
}) => {
  const months = useMemo(() => {
    const set = new Set<string>();
    allRecords.forEach((r) => {
      if (r.attendanceMonth) set.add(r.attendanceMonth);
    });
    return sortMonthsChronologically(Array.from(set));
  }, [allRecords]);

  const { categories, categoryCounts } = useMemo(() => {
    const ordered = getOrderedCategories(allRecords);
    const counts = new Map<string, number>();
    allRecords.forEach((r) => {
      const cat = (r.category || '').trim() || 'Lainnya';
      counts.set(cat, (counts.get(cat) ?? 0) + 1);
    });
    return { categories: ordered, categoryCounts: counts };
  }, [allRecords]);

  const hasFilters =
    filters.category !== 'all' ||
    filters.month !== 'all' ||
    filters.shift !== 'all' ||
    filters.discipline !== 'all' ||
    filters.selectedEmployeeId !== null ||
    filters.search.trim() !== '';

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3.5 no-print animate-panel-enter">
      {/* Row 1: Dynamic Kategori Selector (Kode Divisi) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-700 mr-1 whitespace-nowrap">
            {hasDirectorySource
              ? `Kategori DIVISI (${categories.length}):`
              : `Kategori Unit (${categories.length}):`}
          </span>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() =>
                onFiltersChange({ ...filters, category: 'all', shift: 'all' })
              }
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filters.category === 'all'
                  ? 'bg-white text-slate-900 shadow-sm font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua ({allRecords.length})
            </button>

            {categories.map((cat, idx) => {
              const active = filters.category === cat;
              const count = categoryCounts.get(cat) ?? 0;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() =>
                    onFiltersChange({
                      ...filters,
                      category: active ? 'all' : cat,
                      shift: 'all',
                    })
                  }
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-sky-600 text-white shadow-sm font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {idx + 1}. {cat} ({count})
                </button>
              );
            })}
          </div>
        </div>

        {hasFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-sky-700 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Filter
          </button>
        )}
      </div>

      {/* Row 2: Filter Bulanan (Interactive Quick Month Bar + Dropdown) */}
      <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0">
          <Calendar className="w-3.5 h-3.5 text-sky-600" />
          <span>Filter Bulanan:</span>
        </div>

        <select
          value={filters.month}
          onChange={(e) =>
            onFiltersChange({ ...filters, month: e.target.value })
          }
          aria-label="Filter Bulanan"
          className="h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-600 shrink-0"
        >
          <option value="all">Semua Bulan ({months.length})</option>
          {months.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>

        {months.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 flex-1">
            <button
              type="button"
              onClick={() => onFiltersChange({ ...filters, month: 'all' })}
              className={`px-2.5 py-1 text-xs rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filters.month === 'all'
                  ? 'bg-slate-900 text-white font-semibold'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
              }`}
            >
              Semua
            </button>
            {months.map((m) => {
              const active = filters.month === m;
              return (
                <button
                  key={`qmonth-${m}`}
                  type="button"
                  onClick={() =>
                    onFiltersChange({
                      ...filters,
                      month: active ? 'all' : m,
                    })
                  }
                  className={`px-2.5 py-1 text-xs rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-sky-600 text-white font-semibold'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                  }`}
                >
                  {m}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
