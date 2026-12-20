import React, { useState } from 'react';
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  FolderSync,
  ShieldCheck,
} from 'lucide-react';
import { downloadAttendanceTemplate } from '../utils/attendanceParser';

interface SignedOutConnectProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  notice: string | null;
}

interface ColumnSpec {
  name: string;
  type: string;
  role: string;
}

const EXPECTED_COLUMNS: ColumnSpec[] = [
  {
    name: 'Employee Name',
    type: 'Teks',
    role: 'Nama lengkap karyawan untuk pencarian, leaderboard kedisiplinan, dan profil detail bulanan.',
  },
  {
    name: 'Employee ID',
    type: 'Kode ID',
    role: 'Nomor induk unik karyawan (mis. 17.0703) sebagai kunci pengelompokan riwayat lintas bulan.',
  },
  {
    name: 'Attendance Month',
    type: 'Periode',
    role: 'Bulan & tahun presensi yang otomatis diurutkan secara kronologis pada grafik tren.',
  },
  {
    name: 'Shift',
    type: 'Jadwal',
    role: 'Nama shift dan jam kerja (mis. Office, Guru, Pembina Asrama) untuk perbandingan kepatuhan.',
  },
  {
    name: 'On Time',
    type: 'Angka (Hari)',
    role: 'Jumlah hari hadir tepat waktu untuk menghitung persentase On-Time Rate dan konsistensi.',
  },
  {
    name: 'Late in',
    type: 'Angka (Hari)',
    role: 'Frekuensi keterlambatan masuk kerja yang ditampilkan pada grafik deviasi dan filter tabel.',
  },
  {
    name: 'Early out',
    type: 'Angka (Hari)',
    role: 'Frekuensi pulang lebih awal sebelum jam selesai shift yang ditandai pada komposisi.',
  },
  {
    name: 'Missing hours Late in',
    type: 'Angka (Jam)',
    role: 'Akumulasi jam kerja hilang akibat terlambat masuk untuk analisis beban jam hilang.',
  },
  {
    name: 'Missing hours Early out',
    type: 'Angka (Jam)',
    role: 'Akumulasi jam kerja hilang akibat pulang cepat untuk mengidentifikasi prioritas pembinaan.',
  },
];

export const SignedOutConnect: React.FC<SignedOutConnectProps> = ({
  onSignIn,
  isSigningIn,
  notice,
}) => {
  const [selectedCol, setSelectedCol] = useState<ColumnSpec>(EXPECTED_COLUMNS[0]);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      {/* Top Bar Contract: 3 clean zones */}
      <header className="w-full bg-white border-b border-slate-200 px-6 lg:px-10 h-16 flex items-center justify-between gap-8">
        <div className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          Presensi Analytics
        </div>
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <a href="#kapabilitas" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
            Kapabilitas
          </a>
          <a href="#struktur-kolom" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
            Struktur Data
          </a>
          <button
            type="button"
            onClick={downloadAttendanceTemplate}
            className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Template Excel
          </button>
        </nav>
        <div className="shrink-0">
          <button
            type="button"
            onClick={onSignIn}
            disabled={isSigningIn}
            className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {isSigningIn ? 'Menghubungkan...' : 'Masuk Google'}
          </button>
        </div>
      </header>

      {/* Main Connect Workspace */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-12 lg:py-16 flex flex-col justify-center gap-12 animate-panel-enter">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          {/* Left Hero Column */}
          <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
            <div className="text-xs font-medium text-slate-500 flex items-center gap-2">
              <span>Google Drive</span>
              <span aria-hidden="true">·</span>
              <span>Google Sheets</span>
              <span aria-hidden="true">·</span>
              <span>Sinkronisasi & Ekspor Otomatis</span>
            </div>

            <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-slate-900 leading-[1.15] [text-wrap:balance]">
              Dashboard Presensi Terintegrasi Google Drive
            </h1>

            <p className="text-base text-slate-600 leading-relaxed max-w-xl">
              Hubungkan akun Google Anda untuk membaca file presensi langsung dari
              Google Drive dan Google Sheets, mengeksplorasi infografis kedisiplinan
              secara interaktif, dan mengekspor laporan otomatis.
            </p>

            {notice && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 max-w-xl space-y-2"
              >
                <p className="font-medium leading-relaxed">{notice}</p>
                <ul className="text-xs text-rose-700 list-disc pl-4 space-y-1 leading-relaxed">
                  <li>
                    <strong>Menggunakan akun Google lain:</strong> jika muncul
                    peringatan akses diblokir/pengujian di jendela Google, minta
                    pemilik proyek menambahkan email tersebut ke daftar{' '}
                    <span className="font-semibold">Test Users</span> pada
                    Google Cloud Console (OAuth consent screen) atau mengubah
                    status aplikasi ke{' '}
                    <span className="font-semibold">In production</span>.
                  </li>
                  <li>
                    <strong>Pop-up terblokir:</strong> izinkan pop-up pada ikon
                    di bilah alamat browser, atau buka tautan aplikasi langsung
                    di tab browser baru lalu coba masuk kembali.
                  </li>
                </ul>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={onSignIn}
                disabled={isSigningIn}
                className="gsi-material-button"
              >
                <div className="gsi-material-button-content-wrapper">
                  <div className="gsi-material-button-icon">
                    <svg
                      version="1.1"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 48 48"
                      style={{ display: 'block' }}
                    >
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                      <path fill="none" d="M0 0h48v48H0z" />
                    </svg>
                  </div>
                  <span>
                    {isSigningIn ? 'Menghubungkan...' : 'Sign in with Google'}
                  </span>
                </div>
              </button>

              <span className="text-xs text-slate-500 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-slate-400" />
                Akses baca Drive & Sheets dengan izin Anda
              </span>
            </div>
          </div>

          {/* Right Capabilities Card */}
          <div
            id="kapabilitas"
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col justify-between gap-6"
          >
            <div className="space-y-5">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Kemampuan Dashboard Setelah Terhubung
              </h2>

              <div className="space-y-4 divide-y divide-slate-100">
                <div className="flex items-start gap-3 pt-1">
                  <FileSpreadsheet className="w-5 h-5 text-sky-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      Pembacaan Langsung Google Drive & Sheets
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                      Pilih file Google Sheets, Excel (.xlsx), atau CSV dari Drive Anda dan ganti tab sheet secara dinamis.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 pt-4">
                  <BarChart3 className="w-5 h-5 text-sky-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      Infografis & Grafik Interaktif
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                      Klik grafik tren bulanan, komposisi kedisiplinan, atau performa shift untuk memfilter tabel secara instan.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 pt-4">
                  <FolderSync className="w-5 h-5 text-sky-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      Sinkronisasi & Ekspor Data Otomatis
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                      Jadwalkan pembaruan otomatis dari Google Drive disertai ekspor laporan Excel (.xlsx) atau CSV.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-4">
              <span className="text-xs text-slate-500">
                Siapkan file sesuai format 9 kolom standar
              </span>
              <button
                type="button"
                onClick={downloadAttendanceTemplate}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 hover:text-sky-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Template .xlsx
              </button>
            </div>
          </div>
        </div>

        {/* Interactive Column Structure Explorer */}
        <section
          id="struktur-kolom"
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Eksplorasi Struktur 9 Kolom Data Presensi
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Klik nama kolom di bawah untuk melihat fungsi analitiknya di dalam dashboard
              </p>
            </div>
            <span className="text-xs text-slate-500">
              Google Sheets · Excel (.xlsx / .xls) · CSV
            </span>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  {EXPECTED_COLUMNS.map((col) => {
                    const active = selectedCol.name === col.name;
                    return (
                      <th
                        key={col.name}
                        className="p-0 border-r last:border-r-0 border-slate-200"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedCol(col)}
                          className={`w-full px-3.5 py-2.5 text-left text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                            active
                              ? 'bg-sky-600 text-white'
                              : 'text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {col.name}
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                <tr className="text-xs text-slate-500">
                  {EXPECTED_COLUMNS.map((col) => {
                    const active = selectedCol.name === col.name;
                    return (
                      <td
                        key={`type-${col.name}`}
                        className={`px-3.5 py-2.5 border-r last:border-r-0 border-slate-100 whitespace-nowrap font-mono transition-colors ${
                          active ? 'bg-sky-50 text-sky-900 font-medium' : ''
                        }`}
                      >
                        {col.type}
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="text-slate-700">
              <strong className="text-slate-900">{selectedCol.name}</strong>
              <span className="mx-2 text-slate-400">·</span>
              <span>{selectedCol.role}</span>
            </div>
            <span className="font-mono text-[11px] text-slate-500 shrink-0">
              Tipe: {selectedCol.type}
            </span>
          </div>
        </section>
      </main>
    </div>
  );
};
