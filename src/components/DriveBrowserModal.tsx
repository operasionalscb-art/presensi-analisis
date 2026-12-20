import React, { useEffect, useRef, useState } from 'react';
import {
  FileSpreadsheet,
  FileText,
  RefreshCw,
  Search,
  Upload,
  X,
  ChevronRight,
  Download,
} from 'lucide-react';
import type { DriveFileItem } from '../types/attendance';
import {
  CSV_MIME,
  GOOGLE_SHEET_MIME,
  listDriveAttendanceFiles,
  AuthExpiredError,
} from '../services/googleDrive';
import { downloadAttendanceTemplate } from '../utils/attendanceParser';

interface DriveBrowserModalProps {
  isOpen: boolean;
  mode?: 'attendance' | 'directory';
  accessToken: string;
  onClose: () => void;
  onSelectDriveFile: (file: DriveFileItem) => Promise<void>;
  onSelectLocalFile: (file: File) => Promise<void>;
  onAuthExpired: () => void;
}

function formatFileSize(bytesStr?: string): string {
  if (!bytesStr) return 'Google Sheet';
  const bytes = Number(bytesStr);
  if (Number.isNaN(bytes) || bytes === 0) return 'Google Sheet';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDateId(iso?: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getFileTypeLabel(mimeType: string): string {
  if (mimeType === GOOGLE_SHEET_MIME) return 'Google Sheets';
  if (mimeType === CSV_MIME) return 'CSV';
  return 'Excel';
}

export const DriveBrowserModal: React.FC<DriveBrowserModalProps> = ({
  isOpen,
  mode = 'attendance',
  accessToken,
  onClose,
  onSelectDriveFile,
  onSelectLocalFile,
  onAuthExpired,
}) => {
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [loadingFileId, setLoadingFileId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const fetchFiles = async (query: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const results = await listDriveAttendanceFiles(accessToken, query);
      setFiles(results);
    } catch (err) {
      if (err instanceof AuthExpiredError) {
        onAuthExpired();
        return;
      }
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal memuat daftar file dari Google Drive.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && accessToken) {
      fetchFiles('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, accessToken]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchFiles(search);
  };

  const handleFilePick = async (file: DriveFileItem) => {
    setLoadingFileId(file.id);
    setError(null);
    try {
      await onSelectDriveFile(file);
      onClose();
    } catch (err) {
      if (err instanceof AuthExpiredError) {
        onAuthExpired();
        return;
      }
      setError(
        err instanceof Error ? err.message : 'Gagal membaca isi file.'
      );
    } finally {
      setLoadingFileId(null);
    }
  };

  const handleLocalChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      await onSelectLocalFile(file);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal membaca file lokal.'
      );
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drive-browser-title"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[85vh] flex flex-col shadow-xl animate-panel-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2
              id="drive-browser-title"
              className="font-display text-base font-bold text-slate-900"
            >
              {mode === 'directory'
                ? 'Pilih Sheet / File Master Kategori Karyawan'
                : 'Pilih Sumber Data Presensi dari Google Drive'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {mode === 'directory'
                ? 'Pilih file Google Sheets, Excel (.xlsx), atau CSV berisi NIP, Nama Lengkap, Kode Divisi, dan Nama Jabatan'
                : 'Menampilkan file Google Sheets, Excel (.xlsx/.xls), dan CSV'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search Toolbar */}
        <div className="px-6 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center gap-3">
          <form onSubmit={handleSearchSubmit} className="flex-1 min-w-[200px] flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama file di Google Drive..."
                className="w-full h-9 pl-9 pr-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-600"
              />
            </div>
            <button
              type="submit"
              className="h-9 px-3.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Cari
            </button>
          </form>

          <button
            type="button"
            onClick={() => fetchFiles(search)}
            disabled={isLoading}
            className="h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Segarkan
          </button>
        </div>

        {/* File List */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 min-h-[260px]">
          {error && (
            <div className="m-4 p-3.5 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-between gap-3">
              <span className="text-xs text-rose-800">{error}</span>
              <button
                type="button"
                onClick={() => fetchFiles(search)}
                className="text-xs font-semibold text-rose-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Coba Lagi
              </button>
            </div>
          )}

          {isLoading ? (
            <div className="p-4 space-y-3">
              {[1, 2, 3, 4, 5].map((i) => (
                <div
                  key={i}
                  className="h-12 rounded-lg bg-slate-100 animate-pulse"
                />
              ))}
            </div>
          ) : files.length === 0 ? (
            <div className="py-12 px-6 text-center space-y-3">
              <FileSpreadsheet className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="text-sm font-semibold text-slate-800">
                Tidak ada file spreadsheet atau CSV ditemukan
              </div>
              <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                Pastikan file presensi Anda sudah tersimpan di Google Drive dalam format Google Sheets, Excel (.xlsx), atau CSV.
              </p>
              <button
                type="button"
                onClick={downloadAttendanceTemplate}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-sky-700 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Unduh Template Presensi (.xlsx)
              </button>
            </div>
          ) : (
            files.map((file) => {
              const isPicking = loadingFileId === file.id;
              const isSheet = file.mimeType === GOOGLE_SHEET_MIME;
              return (
                <button
                  key={file.id}
                  type="button"
                  onClick={() => handleFilePick(file)}
                  disabled={loadingFileId !== null}
                  className="w-full px-6 py-3.5 flex items-center justify-between gap-4 text-left hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {isSheet ? (
                      <FileSpreadsheet className="w-5 h-5 text-emerald-600 shrink-0" />
                    ) : (
                      <FileText className="w-5 h-5 text-sky-600 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">
                        {file.name}
                      </div>
                      <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                        <span>{getFileTypeLabel(file.mimeType)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatFileSize(file.size)}</span>
                        <span aria-hidden="true">·</span>
                        <span>Diubah {formatDateId(file.modifiedTime)}</span>
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 flex items-center gap-2 text-xs font-semibold text-sky-700">
                    {isPicking ? (
                      <span>Memuat...</span>
                    ) : (
                      <>
                        <span>Pilih</span>
                        <ChevronRight className="w-4 h-4" />
                      </>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer: Local Upload Fallback + Template */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 rounded-b-xl">
          <div className="flex items-center gap-3">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleLocalChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Unggah File Lokal (.xlsx / .csv)
            </button>
          </div>
          <button
            type="button"
            onClick={downloadAttendanceTemplate}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Unduh Template 9 Kolom
          </button>
        </div>
      </div>
    </div>
  );
};
