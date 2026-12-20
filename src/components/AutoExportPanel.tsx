import React from 'react';
import {
  CheckCircle2,
  CloudUpload,
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
  Timer,
} from 'lucide-react';
import type { AutoExportConfig, ExportFormat } from '../types/attendance';

export interface ExportHistoryItem {
  id: string;
  filename: string;
  target: 'Perangkat' | 'Google Drive';
  rowCount: number;
  timestamp: string;
  webViewLink?: string;
}

interface AutoExportPanelProps {
  recordCount: number;
  config: AutoExportConfig;
  onConfigChange: (next: AutoExportConfig) => void;
  onExportNow: (format: ExportFormat) => void;
  onRequestDriveUpload: (format: ExportFormat) => void;
  onPrintInfographic: () => void;
  isUploadingToDrive: boolean;
  history: ExportHistoryItem[];
}

export const AutoExportPanel: React.FC<AutoExportPanelProps> = ({
  recordCount,
  config,
  onConfigChange,
  onExportNow,
  onRequestDriveUpload,
  onPrintInfographic,
  isUploadingToDrive,
  history,
}) => {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <h3 className="font-display text-base font-semibold text-slate-900">
            Ekspor Laporan & Otomatisasi
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            Mengekspor {recordCount.toLocaleString('id-ID')} baris data aktif beserta ringkasan per karyawan dan shift
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onExportNow('xlsx-summary')}
            disabled={recordCount === 0}
            className="h-9 px-3.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Unduh Excel Ringkasan (.xlsx)
          </button>

          <button
            type="button"
            onClick={() => onExportNow('csv')}
            disabled={recordCount === 0}
            className="h-9 px-3.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <FileText className="w-3.5 h-3.5" />
            Unduh CSV
          </button>

          <button
            type="button"
            onClick={() => onExportNow('pdf')}
            disabled={recordCount === 0}
            className="h-9 px-3.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak / Unduh PDF (.pdf)
          </button>

          <button
            type="button"
            onClick={onPrintInfographic}
            disabled={recordCount === 0}
            title="Cetak langsung via dialog print browser"
            className="h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Printer className="w-3.5 h-3.5" />
            Print Halaman
          </button>

          <button
            type="button"
            onClick={() => onRequestDriveUpload('xlsx-summary')}
            disabled={recordCount === 0 || isUploadingToDrive}
            className="h-9 px-3.5 text-xs font-semibold text-sky-700 bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <CloudUpload className="w-3.5 h-3.5" />
            {isUploadingToDrive ? 'Menyimpan...' : 'Simpan ke Google Drive'}
          </button>
        </div>
      </div>

      {/* Auto-Export Schedule Configuration */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <Timer className="w-4 h-4 text-sky-600 shrink-0" />
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  Ekspor Data Otomatis ke Perangkat
                </div>
                <div className="text-xs text-slate-500">
                  Unduh laporan secara otomatis saat data Drive tersinkron atau sesuai jadwal
                </div>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={config.enabled}
              onClick={() =>
                onConfigChange({ ...config, enabled: !config.enabled })
              }
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                config.enabled ? 'bg-sky-600' : 'bg-slate-200'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition duration-200 ${
                  config.enabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Format Ekspor Otomatis
              </label>
              <select
                value={config.format}
                onChange={(e) =>
                  onConfigChange({
                    ...config,
                    format: e.target.value as ExportFormat,
                  })
                }
                className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-600"
              >
                <option value="xlsx-summary">
                  Excel Ringkasan (.xlsx Multi-Sheet)
                </option>
                <option value="pdf">Laporan PDF (.pdf)</option>
                <option value="xlsx-raw">Excel Data Mentah (.xlsx)</option>
                <option value="csv">Data CSV (.csv)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Pemicu Ekspor Otomatis
              </label>
              <select
                value={config.trigger}
                onChange={(e) =>
                  onConfigChange({
                    ...config,
                    trigger: e.target.value as AutoExportConfig['trigger'],
                  })
                }
                className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-600"
              >
                <option value="on-sync">
                  Setiap Sinkronisasi Google Drive
                </option>
                <option value="interval-5m">Berkala Setiap 5 Menit</option>
                <option value="interval-15m">Berkala Setiap 15 Menit</option>
              </select>
            </div>
          </div>

          <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2 pt-1 tabular-nums">
            <span>
              Status:{' '}
              <strong
                className={
                  config.enabled ? 'text-emerald-700' : 'text-slate-700'
                }
              >
                {config.enabled ? 'Aktif' : 'Nonaktif'}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Ekspor terakhir:{' '}
              {config.lastExportedAt ? config.lastExportedAt : 'Belum ada'}
            </span>
            <span aria-hidden="true">·</span>
            <span>Total ekspor sesi ini: {config.exportCount}</span>
          </div>
        </div>

        {/* Export History Log */}
        <div className="lg:col-span-5 border-t lg:border-t-0 lg:border-l border-slate-100 pt-4 lg:pt-0 lg:pl-6">
          <div className="text-xs font-semibold text-slate-800 mb-3">
            Riwayat Ekspor Sesi Ini
          </div>
          {history.length === 0 ? (
            <div className="text-xs text-slate-400 py-4">
              Belum ada file yang diekspor pada sesi ini.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-40 overflow-y-auto">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="py-2 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0 flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-medium text-slate-800 truncate">
                        {item.filename}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {item.target} · {item.rowCount} baris · {item.timestamp}
                      </div>
                    </div>
                  </div>
                  {item.webViewLink ? (
                    <a
                      href={item.webViewLink}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] font-semibold text-sky-700 hover:underline whitespace-nowrap shrink-0"
                    >
                      Buka Drive
                    </a>
                  ) : (
                    <Download className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
