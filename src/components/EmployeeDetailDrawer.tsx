import React, { useEffect, useMemo } from 'react';
import { ChevronLeft, ChevronRight, Download, X } from 'lucide-react';
import type { AttendanceRecord } from '../types/attendance';
import {
  generateExportArtifact,
  sortMonthsChronologically,
  triggerBlobDownload,
} from '../utils/attendanceParser';

interface EmployeeDetailDrawerProps {
  employeeId: string | null;
  allRecords: AttendanceRecord[];
  onClose: () => void;
  onNavigateEmployee: (employeeId: string) => void;
}

export const EmployeeDetailDrawer: React.FC<EmployeeDetailDrawerProps> = ({
  employeeId,
  allRecords,
  onClose,
  onNavigateEmployee,
}) => {
  const uniqueEmployeeIds = useMemo(() => {
    const seen = new Set<string>();
    const ids: string[] = [];
    allRecords.forEach((r) => {
      if (r.employeeId && !seen.has(r.employeeId)) {
        seen.add(r.employeeId);
        ids.push(r.employeeId);
      }
    });
    return ids;
  }, [allRecords]);

  useEffect(() => {
    if (!employeeId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [employeeId, onClose]);

  const employeeRecords = useMemo(() => {
    if (!employeeId) return [];
    const list = allRecords.filter((r) => r.employeeId === employeeId);
    const monthsOrder = sortMonthsChronologically(
      list.map((r) => r.attendanceMonth)
    );
    return [...list].sort(
      (a, b) =>
        monthsOrder.indexOf(a.attendanceMonth) -
        monthsOrder.indexOf(b.attendanceMonth)
    );
  }, [employeeId, allRecords]);

  if (!employeeId || employeeRecords.length === 0) return null;

  const currentIdx = uniqueEmployeeIds.indexOf(employeeId);
  const prevId = currentIdx > 0 ? uniqueEmployeeIds[currentIdx - 1] : null;
  const nextId =
    currentIdx >= 0 && currentIdx < uniqueEmployeeIds.length - 1
      ? uniqueEmployeeIds[currentIdx + 1]
      : null;

  const primary = employeeRecords[0];
  const totals = employeeRecords.reduce(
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

  const totalEvents = totals.onTime + totals.lateIn + totals.earlyOut;
  const rate = totalEvents > 0 ? (totals.onTime / totalEvents) * 100 : 0;
  const maxMonthDays = Math.max(
    1,
    ...employeeRecords.map((r) => r.onTime + r.lateIn + r.earlyOut)
  );

  const handleExportEmployee = () => {
    const safeName = primary.employeeName.replace(/[^a-zA-Z0-9_-]/g, '_');
    const artifact = generateExportArtifact(
      employeeRecords,
      'xlsx-raw',
      `Presensi_${safeName}`
    );
    triggerBlobDownload(artifact.blob, artifact.filename);
  };

  const handleExportEmployeePdf = () => {
    const safeName = primary.employeeName.replace(/[^a-zA-Z0-9_-]/g, '_');
    const artifact = generateExportArtifact(
      employeeRecords,
      'pdf',
      `Presensi_${safeName}`,
      `Karyawan ${primary.employeeName} (${primary.employeeId})`
    );
    triggerBlobDownload(artifact.blob, artifact.filename);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/35 flex justify-end no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="employee-drawer-title"
      onClick={onClose}
    >
      <div
        className="bg-white w-full max-w-lg h-full border-l border-slate-200 shadow-2xl flex flex-col animate-drawer-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with Prev/Next Switcher */}
        <div className="px-6 py-5 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3
              id="employee-drawer-title"
              className="font-display text-lg font-bold text-slate-900 truncate"
            >
              {primary.employeeName}
            </h3>
            <div className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="font-mono">{primary.employeeId}</span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-slate-700">{primary.category}</span>
              {primary.divisionCode && primary.divisionCode !== primary.category && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Divisi {primary.divisionCode}</span>
                </>
              )}
              {primary.jobTitle && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{primary.jobTitle}</span>
                </>
              )}
              {primary.employmentStatus && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{primary.employmentStatus}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="truncate">{primary.shift}</span>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={!prevId}
              onClick={() => prevId && onNavigateEmployee(prevId)}
              title="Karyawan sebelumnya"
              className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={!nextId}
              onClick={() => nextId && onNavigateEmployee(nextId)}
              title="Karyawan berikutnya"
              className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
              aria-label="Tutup detail karyawan"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Summary Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
            <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70">
              <div className="text-[11px] text-slate-500">On-Time Rate</div>
              <div className="font-display text-lg font-bold text-slate-900 mt-0.5">
                {rate.toFixed(1)}%
              </div>
            </div>
            <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70">
              <div className="text-[11px] text-slate-500">Total On Time</div>
              <div className="font-display text-lg font-bold text-emerald-700 mt-0.5">
                {totals.onTime} hr
              </div>
            </div>
            <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70">
              <div className="text-[11px] text-slate-500">Late / Early</div>
              <div className="font-display text-lg font-bold text-amber-700 mt-0.5">
                {totals.lateIn} / {totals.earlyOut}
              </div>
            </div>
            <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70">
              <div className="text-[11px] text-slate-500">Jam Hilang</div>
              <div className="font-display text-lg font-bold text-rose-700 mt-0.5">
                {totals.missingLate + totals.missingEarly} j
              </div>
            </div>
          </div>

          {/* Mini Monthly Trajectory Infographic */}
          {employeeRecords.length > 1 && (
            <div className="border border-slate-200 rounded-lg p-4 space-y-3">
              <div className="text-xs font-semibold text-slate-800">
                Grafik Konsistensi Bulanan
              </div>
              <div className="h-24 flex items-end gap-2 pt-3 border-b border-slate-100">
                {employeeRecords.map((rec) => {
                  const total = rec.onTime + rec.lateIn + rec.earlyOut;
                  const hPct = Math.max(
                    12,
                    Math.round((total / maxMonthDays) * 100)
                  );
                  const onTimePct = total > 0 ? (rec.onTime / total) * 100 : 0;
                  return (
                    <div
                      key={`mini-${rec.id}`}
                      className="flex-1 h-full flex flex-col items-center justify-end gap-1"
                    >
                      <span className="font-mono text-[10px] text-slate-600 tabular-nums">
                        {rec.onTime}
                      </span>
                      <div
                        className="w-full max-w-[32px] bg-rose-400 rounded-t overflow-hidden flex flex-col-reverse"
                        style={{ height: `${hPct}%` }}
                      >
                        <div
                          className="w-full bg-emerald-600"
                          style={{ height: `${onTimePct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center gap-2 text-[10px] text-slate-500">
                {employeeRecords.map((rec) => (
                  <div
                    key={`lbl-${rec.id}`}
                    className="flex-1 text-center truncate"
                  >
                    {rec.attendanceMonth}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Monthly Breakdown */}
          <div>
            <h4 className="font-display text-xs font-semibold text-slate-700 mb-3">
              Riwayat Presensi Per Bulan ({employeeRecords.length} bulan)
            </h4>
            <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
              {employeeRecords.map((rec) => (
                <div
                  key={rec.id}
                  className="p-3.5 flex items-center justify-between gap-4 text-xs tabular-nums"
                >
                  <div>
                    <div className="font-semibold text-slate-900">
                      {rec.attendanceMonth}
                    </div>
                    <div className="text-slate-500 mt-0.5">{rec.shift}</div>
                  </div>
                  <div className="text-right space-y-0.5 font-mono">
                    <div className="text-emerald-700 font-semibold">
                      On Time: {rec.onTime}
                    </div>
                    <div className="text-slate-500 text-[11px]">
                      Late: {rec.lateIn} ({rec.missingHoursLateIn}j) · Early:{' '}
                      {rec.earlyOut} ({rec.missingHoursEarlyOut}j)
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportEmployee}
              className="h-9 px-3.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Ekspor (.xlsx)
            </button>
            <button
              type="button"
              onClick={handleExportEmployeePdf}
              className="h-9 px-3.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Cetak / Unduh PDF
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
