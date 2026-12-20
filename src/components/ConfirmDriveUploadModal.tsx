import React from 'react';
import { CloudUpload, X } from 'lucide-react';

interface ConfirmDriveUploadModalProps {
  isOpen: boolean;
  filename: string;
  rowCount: number;
  isSubmitting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export const ConfirmDriveUploadModal: React.FC<ConfirmDriveUploadModalProps> = ({
  isOpen,
  filename,
  rowCount,
  isSubmitting,
  onCancel,
  onConfirm,
}) => {
  React.useEffect(() => {
    if (!isOpen || isSubmitting) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isSubmitting, onCancel]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-drive-upload-title"
      onClick={() => !isSubmitting && onCancel()}
    >
      <div
        className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 shadow-xl space-y-5 animate-panel-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-sky-50 border border-sky-200 flex items-center justify-center shrink-0">
              <CloudUpload className="w-5 h-5 text-sky-700" />
            </div>
            <div>
              <h3
                id="confirm-drive-upload-title"
                className="font-display text-base font-bold text-slate-900"
              >
                Simpan Laporan ke Google Drive?
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Konfirmasi pembuatan file baru di Google Drive Anda
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500">Nama File</span>
            <span className="font-mono font-medium text-slate-900 truncate max-w-[230px]">
              {filename}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500">Isi Laporan</span>
            <span className="font-medium text-slate-900 tabular-nums">
              {rowCount.toLocaleString('id-ID')} baris + Ringkasan Karyawan & Shift
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500">Tujuan</span>
            <span className="font-medium text-slate-900">
              Root Folder Google Drive Anda
            </span>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-1">
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="h-9 px-4 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isSubmitting}
            className="h-9 px-4 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? 'Mengunggah...' : 'Ya, Simpan ke Drive'}
          </button>
        </div>
      </div>
    </div>
  );
};
