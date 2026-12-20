import * as XLSX from 'xlsx';
import type {
  AttendanceRecord,
  EmployeeDirectoryEntry,
  EmployeeRankingItem,
  ExportFormat,
  ShiftCategory,
} from '../types/attendance';
import { generateAttendancePdfBlob } from './pdfExport';

export function categorizeShift(shift: string): ShiftCategory {
  const s = shift.trim().toLowerCase();
  if (
    s.includes('asrama') ||
    s.includes('pembina') ||
    s.includes('boarding') ||
    s.includes('dorm') ||
    s.includes('musyrif') ||
    s.includes('pengasuh')
  ) {
    return 'Asrama';
  }
  if (
    s.includes('guru') ||
    s.includes('akademik') ||
    s.includes('pengajar') ||
    s.includes('teacher') ||
    s.includes('dosen') ||
    s.includes('instruktur') ||
    s.includes('kurikulum') ||
    s.includes('wali kelas') ||
    s.includes('pustaka')
  ) {
    return 'Akademik / Guru';
  }
  return 'Operasional';
}

export function mapDivisionToCategory(
  divisionCode: string,
  jobTitle = '',
  shiftFallback = ''
): ShiftCategory {
  const cleanDiv = divisionCode.trim().replace(/\s+/g, ' ');
  if (cleanDiv) {
    return cleanDiv;
  }

  const job = jobTitle.trim().toLowerCase();
  if (job) {
    if (
      job.includes('asrama') ||
      job.includes('keasramaan') ||
      job.includes('pembina')
    ) {
      return 'Asrama';
    }
    if (
      job.includes('guru') ||
      job.includes('kepala sekolah') ||
      job.includes('kurikulum') ||
      job.includes('akademik') ||
      job.includes('wali kelas') ||
      job.includes('pustakawan')
    ) {
      return 'Akademik';
    }
  }

  return categorizeShift(shiftFallback);
}

export function getOrderedCategories(records: AttendanceRecord[]): string[] {
  const counts = new Map<string, number>();
  records.forEach((r) => {
    const cat = (r.category || '').trim() || 'Lainnya';
    counts.set(cat, (counts.get(cat) ?? 0) + 1);
  });
  return Array.from(counts.keys()).sort((a, b) => {
    if (a === 'Lainnya' && b !== 'Lainnya') return 1;
    if (b === 'Lainnya' && a !== 'Lainnya') return -1;
    const diff = (counts.get(b) ?? 0) - (counts.get(a) ?? 0);
    if (diff !== 0) return diff;
    return a.localeCompare(b, 'id');
  });
}

const EMPTY_DIVISION_TOKENS = new Set([
  '',
  '-',
  '--',
  '—',
  'null',
  'undefined',
  'n/a',
  'na',
  'none',
  'kosong',
  '(blank)',
]);

export function normalizeDivisionLabel(rawValue: unknown): string {
  const collapsed = String(rawValue ?? '')
    .trim()
    .replace(/\s+/g, ' ');
  if (EMPTY_DIVISION_TOKENS.has(collapsed.toLowerCase())) {
    return '';
  }
  return collapsed;
}

type DirectoryColumnKey =
  | 'nip'
  | 'fullName'
  | 'email'
  | 'phone'
  | 'divisionCode'
  | 'jobTitle'
  | 'status';

const DIRECTORY_HEADER_ALIASES: Record<DirectoryColumnKey, string[]> = {
  nip: ['nip', 'employee id', 'id karyawan', 'nik', 'id pegawai', 'emp id'],
  fullName: ['nama lengkap', 'employee name', 'nama', 'full name', 'name'],
  email: ['email', 'e-mail', 'alamat email'],
  phone: ['telepon', 'no telepon', 'no hp', 'hp', 'phone', 'whatsapp'],
  divisionCode: [
    'kode divisi',
    'kd divisi',
    'kode unit',
    'divisi',
    'division',
    'division code',
    'kategori',
    'unit',
    'departemen',
    'bagian',
  ],
  jobTitle: ['nama jabatan', 'jabatan', 'posisi', 'position', 'job title'],
  status: ['status', 'status karyawan', 'aktif'],
};

export function parseMatrixToDirectoryEntries(rows: unknown[][]): {
  entries: EmployeeDirectoryEntry[];
  isValidDirectorySheet: boolean;
} {
  if (!rows || rows.length < 2) {
    return { entries: [], isValidDirectorySheet: false };
  }

  const maxScan = Math.min(rows.length, 15);
  let headerRowIndex = 0;
  let bestMap: Partial<Record<DirectoryColumnKey, number>> = {};
  let bestScore = 0;

  for (let r = 0; r < maxScan; r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;

    const currentMap: Partial<Record<DirectoryColumnKey, number>> = {};
    let score = 0;

    row.forEach((cell, colIdx) => {
      const normalized = normalizeHeader(cell);
      if (!normalized) return;

      (Object.keys(DIRECTORY_HEADER_ALIASES) as DirectoryColumnKey[]).forEach(
        (key) => {
          if (currentMap[key] !== undefined) return;
          const aliases = DIRECTORY_HEADER_ALIASES[key];
          if (aliases.includes(normalized)) {
            currentMap[key] = colIdx;
            score += 2;
          } else if (
            aliases.some((alias) => normalized.includes(alias) && alias.length >= 4)
          ) {
            currentMap[key] = colIdx;
            score += 1;
          }
        }
      );
    });

    if (score > bestScore) {
      bestScore = score;
      headerRowIndex = r;
      bestMap = currentMap;
    }
  }

  const hasIdOrName =
    bestMap.nip !== undefined || bestMap.fullName !== undefined;
  const hasDivisionOrRole =
    bestMap.divisionCode !== undefined || bestMap.jobTitle !== undefined;

  if (!hasIdOrName || !hasDivisionOrRole) {
    return { entries: [], isValidDirectorySheet: false };
  }

  // Ensure an Attendance sheet that happens to contain a DIVISI column is NOT mistaken for a directory-only sheet
  const headerCells = Array.isArray(rows[headerRowIndex])
    ? rows[headerRowIndex].map((c) => normalizeHeader(c))
    : [];
  const looksLikeAttendanceSheet =
    headerCells.some((h) => h === 'attendance month' || h === 'bulan presensi') ||
    (headerCells.some((h) => h === 'on time' || h === 'tepat waktu') &&
      headerCells.some((h) => h === 'late in' || h === 'terlambat'));
  if (looksLikeAttendanceSheet) {
    return { entries: [], isValidDirectorySheet: false };
  }

  const entries: EmployeeDirectoryEntry[] = [];
  for (let i = headerRowIndex + 1; i < rows.length; i++) {
    const row = rows[i];
    if (!Array.isArray(row)) continue;

    const getCell = (key: DirectoryColumnKey) => {
      const idx = bestMap[key];
      return idx !== undefined ? String(row[idx] ?? '').trim() : '';
    };

    const nip = getCell('nip');
    const fullName = getCell('fullName');
    const divisionCode = getCell('divisionCode');
    const jobTitle = getCell('jobTitle');
    const status = getCell('status') || 'Aktif';
    const email = getCell('email');
    const phone = getCell('phone');

    if (!nip && !fullName) continue;

    entries.push({
      nip,
      fullName,
      email: email || undefined,
      phone: phone || undefined,
      divisionCode,
      jobTitle,
      status,
      mappedCategory: mapDivisionToCategory(divisionCode, jobTitle),
    });
  }

  return { entries, isValidDirectorySheet: entries.length > 0 };
}

function normalizeLookupKey(val: string): string {
  return val.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function applySheet1DivisiCategories(
  records: AttendanceRecord[]
): { records: AttendanceRecord[]; filledCount: number; lainnyaCount: number } {
  const canonicalDivisions = new Map<string, string>();

  // First pass: register canonical division labels consistently (preserve first non-all-lowercase spelling)
  records.forEach((r) => {
    const clean = normalizeDivisionLabel(r.sheet1Division);
    if (!clean) return;
    const key = normalizeLookupKey(clean);
    const existing = canonicalDivisions.get(key);
    if (!existing) {
      canonicalDivisions.set(key, clean);
    } else if (existing === existing.toLowerCase() && clean !== clean.toLowerCase()) {
      canonicalDivisions.set(key, clean);
    }
  });

  let filledCount = 0;
  let lainnyaCount = 0;

  const updated = records.map((r) => {
    const clean = normalizeDivisionLabel(r.sheet1Division);
    if (!clean) {
      lainnyaCount += 1;
      return {
        ...r,
        category: 'Lainnya',
        divisionCode: undefined,
        categorySource: 'sheet1-divisi' as const,
      };
    }
    const canonical = canonicalDivisions.get(normalizeLookupKey(clean)) || clean;
    filledCount += 1;
    return {
      ...r,
      category: canonical,
      divisionCode: canonical,
      categorySource: 'sheet1-divisi' as const,
    };
  });

  return { records: updated, filledCount, lainnyaCount };
}

export function applyDirectoryCategories(
  records: AttendanceRecord[],
  directoryEntries: EmployeeDirectoryEntry[]
): { records: AttendanceRecord[]; matchedCount: number } {
  if (directoryEntries.length === 0) {
    return {
      records: records.map((r) => ({
        ...r,
        category: categorizeShift(r.shift) || 'Lainnya',
        divisionCode: undefined,
        jobTitle: undefined,
        employmentStatus: undefined,
        categorySource: 'shift-fallback',
      })),
      matchedCount: 0,
    };
  }

  const byNip = new Map<string, EmployeeDirectoryEntry>();
  const byName = new Map<string, EmployeeDirectoryEntry>();
  const canonicalDivisions = new Map<string, string>();

  directoryEntries.forEach((entry) => {
    const cleanDiv = normalizeDivisionLabel(entry.divisionCode);
    if (cleanDiv) {
      const divKey = normalizeLookupKey(cleanDiv);
      const existing = canonicalDivisions.get(divKey);
      if (!existing) {
        canonicalDivisions.set(divKey, cleanDiv);
      } else if (
        existing === existing.toLowerCase() &&
        cleanDiv !== cleanDiv.toLowerCase()
      ) {
        canonicalDivisions.set(divKey, cleanDiv);
      }
    }
    if (entry.nip) {
      byNip.set(normalizeLookupKey(entry.nip), entry);
    }
    if (entry.fullName) {
      byName.set(normalizeLookupKey(entry.fullName), entry);
    }
  });

  let matchedCount = 0;
  const updated = records.map((r) => {
    const match =
      (r.employeeId && byNip.get(normalizeLookupKey(r.employeeId))) ||
      (r.employeeName && byName.get(normalizeLookupKey(r.employeeName))) ||
      undefined;

    if (match) {
      matchedCount += 1;
      const cleanDiv = normalizeDivisionLabel(match.divisionCode);
      const canonicalDiv = cleanDiv
        ? canonicalDivisions.get(normalizeLookupKey(cleanDiv)) || cleanDiv
        : '';
      return {
        ...r,
        category: canonicalDiv || 'Lainnya',
        divisionCode: canonicalDiv || undefined,
        jobTitle: match.jobTitle || undefined,
        employmentStatus: match.status || undefined,
        categorySource: 'sheet-directory' as const,
      };
    }

    return {
      ...r,
      category: 'Lainnya',
      divisionCode: undefined,
      jobTitle: undefined,
      employmentStatus: undefined,
      categorySource: 'shift-fallback' as const,
    };
  });

  return { records: updated, matchedCount };
}

export function computeEmployeeRankings(
  records: AttendanceRecord[],
  sortBy: 'discipline' | 'onTime' | 'issues' = 'discipline'
): EmployeeRankingItem[] {
  const empMap = new Map<
    string,
    {
      employeeId: string;
      employeeName: string;
      category: ShiftCategory;
      divisionCode?: string;
      jobTitle?: string;
      shift: string;
      months: Set<string>;
      onTime: number;
      lateIn: number;
      earlyOut: number;
      missingLate: number;
      missingEarly: number;
    }
  >();

  records.forEach((r) => {
    const key = `${r.employeeId || r.employeeName}`;
    const existing = empMap.get(key) ?? {
      employeeId: r.employeeId,
      employeeName: r.employeeName,
      category: r.category,
      divisionCode: r.divisionCode,
      jobTitle: r.jobTitle,
      shift: r.shift,
      months: new Set<string>(),
      onTime: 0,
      lateIn: 0,
      earlyOut: 0,
      missingLate: 0,
      missingEarly: 0,
    };
    if (r.attendanceMonth) existing.months.add(r.attendanceMonth);
    existing.onTime += r.onTime;
    existing.lateIn += r.lateIn;
    existing.earlyOut += r.earlyOut;
    existing.missingLate += r.missingHoursLateIn;
    existing.missingEarly += r.missingHoursEarlyOut;
    empMap.set(key, existing);
  });

  const list: Omit<EmployeeRankingItem, 'rank'>[] = Array.from(
    empMap.values()
  ).map((e) => {
    const totalEvents = e.onTime + e.lateIn + e.earlyOut;
    const onTimeRate = totalEvents > 0 ? (e.onTime / totalEvents) * 100 : 0;
    const totalMissingHours = e.missingLate + e.missingEarly;
    const disciplineScore =
      onTimeRate * 10 +
      e.onTime -
      totalMissingHours * 5 -
      (e.lateIn + e.earlyOut) * 3;
    return {
      employeeId: e.employeeId,
      employeeName: e.employeeName,
      category: e.category,
      divisionCode: e.divisionCode,
      jobTitle: e.jobTitle,
      shift: e.shift,
      monthsCount: Math.max(1, e.months.size),
      onTime: e.onTime,
      lateIn: e.lateIn,
      earlyOut: e.earlyOut,
      missingHoursLateIn: e.missingLate,
      missingHoursEarlyOut: e.missingEarly,
      totalMissingHours,
      onTimeRate,
      disciplineScore,
    };
  });

  list.sort((a, b) => {
    if (sortBy === 'onTime') {
      if (b.onTime !== a.onTime) return b.onTime - a.onTime;
      return b.onTimeRate - a.onTimeRate;
    }
    if (sortBy === 'issues') {
      if (b.totalMissingHours !== a.totalMissingHours)
        return b.totalMissingHours - a.totalMissingHours;
      return b.lateIn + b.earlyOut - (a.lateIn + a.earlyOut);
    }
    if (Math.abs(b.onTimeRate - a.onTimeRate) > 0.01) {
      return b.onTimeRate - a.onTimeRate;
    }
    if (a.totalMissingHours !== b.totalMissingHours) {
      return a.totalMissingHours - b.totalMissingHours;
    }
    return b.onTime - a.onTime;
  });

  return list.map((item, idx) => ({
    ...item,
    rank: idx + 1,
  }));
}

const MONTH_INDEX: Record<string, number> = {
  january: 0, jan: 0, januari: 0,
  february: 1, feb: 1, februari: 1,
  march: 2, mar: 2, maret: 2,
  april: 3, apr: 3,
  may: 4, mei: 4,
  june: 5, jun: 5, juni: 5,
  july: 6, jul: 6, juli: 6,
  august: 7, aug: 7, agustus: 7, agu: 7,
  september: 8, sep: 8, sept: 8,
  october: 9, oct: 9, oktober: 9, okt: 9,
  november: 10, nov: 10,
  december: 11, dec: 11, desember: 11, des: 11,
};

export function parseAttendanceMonthSortKey(monthStr: string): number {
  const cleaned = monthStr.trim().toLowerCase();
  const parts = cleaned.split(/[\s\-_/]+/);
  let year = 0;
  let month = -1;

  for (const part of parts) {
    if (/^\d{4}$/.test(part)) {
      year = parseInt(part, 10);
    } else if (MONTH_INDEX[part] !== undefined) {
      month = MONTH_INDEX[part];
    } else if (/^\d{1,2}$/.test(part)) {
      const n = parseInt(part, 10);
      if (n >= 1 && n <= 12) month = n - 1;
    }
  }

  if (year > 0 && month >= 0) {
    return year * 100 + month;
  }
  const parsed = Date.parse(monthStr);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function sortMonthsChronologically(months: string[]): string[] {
  return [...months].sort((a, b) => {
    const ka = parseAttendanceMonthSortKey(a);
    const kb = parseAttendanceMonthSortKey(b);
    if (ka !== kb) return ka - kb;
    return a.localeCompare(b);
  });
}

function normalizeHeader(header: unknown): string {
  return String(header ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, ' ');
}

function toNumber(val: unknown): number {
  if (typeof val === 'number' && !Number.isNaN(val)) return val;
  if (val === null || val === undefined || val === '') return 0;
  const cleaned = String(val).replace(/,/g, '.').replace(/[^\d.-]/g, '');
  const parsed = Number(cleaned);
  return Number.isNaN(parsed) ? 0 : parsed;
}

type ColumnKey =
  | 'employeeName'
  | 'employeeId'
  | 'attendanceMonth'
  | 'shift'
  | 'onTime'
  | 'lateIn'
  | 'earlyOut'
  | 'missingHoursLateIn'
  | 'missingHoursEarlyOut'
  | 'divisi';

const HEADER_ALIASES: Record<ColumnKey, string[]> = {
  employeeName: ['employee name', 'nama karyawan', 'nama', 'name', 'employee'],
  employeeId: ['employee id', 'id karyawan', 'nik', 'nip', 'emp id', 'id'],
  attendanceMonth: ['attendance month', 'bulan presensi', 'bulan', 'month', 'periode', 'period'],
  shift: ['shift', 'jadwal', 'jam kerja', 'schedule'],
  onTime: ['on time', 'tepat waktu', 'ontime', 'hadir tepat waktu'],
  lateIn: ['late in', 'terlambat', 'late', 'telat masuk'],
  earlyOut: ['early out', 'pulang cepat', 'early', 'keluar awal'],
  missingHoursLateIn: [
    'missing hours late in',
    'jam hilang terlambat',
    'missing hour late in',
    'late in hours',
    'jam terlambat',
  ],
  missingHoursEarlyOut: [
    'missing hours early out',
    'jam hilang pulang cepat',
    'missing hour early out',
    'early out hours',
    'jam pulang cepat',
  ],
  divisi: [
    'divisi',
    'division',
    'kode divisi',
    'kd divisi',
    'division code',
    'kategori',
    'unit',
    'departemen',
    'bagian',
  ],
};

function detectHeaderRow(rows: unknown[][]): {
  headerRowIndex: number;
  columnMap: Partial<Record<ColumnKey, number>>;
} {
  const maxScan = Math.min(rows.length, 15);
  let bestRowIndex = 0;
  let bestMap: Partial<Record<ColumnKey, number>> = {};
  let bestScore = 0;

  for (let r = 0; r < maxScan; r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;

    const currentMap: Partial<Record<ColumnKey, number>> = {};
    let score = 0;

    row.forEach((cell, colIdx) => {
      const normalized = normalizeHeader(cell);
      if (!normalized) return;

      (Object.keys(HEADER_ALIASES) as ColumnKey[]).forEach((key) => {
        if (currentMap[key] !== undefined) return;
        const aliases = HEADER_ALIASES[key];
        if (aliases.includes(normalized)) {
          currentMap[key] = colIdx;
          score += 2;
        } else if (aliases.some((alias) => normalized.includes(alias) && alias.length >= 4)) {
          currentMap[key] = colIdx;
          score += 1;
        }
      });
    });

    if (score > bestScore) {
      bestScore = score;
      bestRowIndex = r;
      bestMap = currentMap;
    }
  }

  return { headerRowIndex: bestRowIndex, columnMap: bestMap };
}

export function parseMatrixToAttendanceRecords(rows: unknown[][]): {
  records: AttendanceRecord[];
  matchedColumns: string[];
  missingColumns: string[];
  hasDivisiColumn: boolean;
} {
  if (!rows || rows.length < 2) {
    return {
      records: [],
      matchedColumns: [],
      missingColumns: [],
      hasDivisiColumn: false,
    };
  }

  const { headerRowIndex, columnMap } = detectHeaderRow(rows);

  const coreLabels: Record<Exclude<ColumnKey, 'divisi'>, string> = {
    employeeName: 'Employee Name',
    employeeId: 'Employee ID',
    attendanceMonth: 'Attendance Month',
    shift: 'Shift',
    onTime: 'On Time',
    lateIn: 'Late in',
    earlyOut: 'Early out',
    missingHoursLateIn: 'Missing hours Late in',
    missingHoursEarlyOut: 'Missing hours Early out',
  };

  const matchedColumns: string[] = [];
  const missingColumns: string[] = [];

  (Object.keys(coreLabels) as Array<Exclude<ColumnKey, 'divisi'>>).forEach((k) => {
    if (columnMap[k] !== undefined) {
      matchedColumns.push(coreLabels[k]);
    } else {
      missingColumns.push(coreLabels[k]);
    }
  });

  if (columnMap.divisi !== undefined) {
    matchedColumns.push('DIVISI');
  }

  if (matchedColumns.length < 3 && Array.isArray(rows[0]) && rows[0].length >= 9) {
    columnMap.employeeName = 0;
    columnMap.employeeId = 1;
    columnMap.attendanceMonth = 2;
    columnMap.shift = 3;
    columnMap.onTime = 4;
    columnMap.lateIn = 5;
    columnMap.earlyOut = 6;
    columnMap.missingHoursLateIn = 7;
    columnMap.missingHoursEarlyOut = 8;
    if (rows[0].length >= 10) {
      columnMap.divisi = 9;
    }
  }

  const hasDivisiColumn = columnMap.divisi !== undefined;

  const rawRecords: AttendanceRecord[] = [];
  for (let i = headerRowIndex + 1; i < rows.length; i++) {
    const row = rows[i];
    if (!Array.isArray(row)) continue;

    const getCell = (key: ColumnKey) => {
      const idx = columnMap[key];
      return idx !== undefined ? row[idx] : undefined;
    };

    const employeeName = String(getCell('employeeName') ?? '').trim();
    const employeeId = String(getCell('employeeId') ?? '').trim();
    const attendanceMonth = String(getCell('attendanceMonth') ?? '').trim();
    const shift = String(getCell('shift') ?? '').trim() || 'Umum';
    const rawDiv = hasDivisiColumn
      ? normalizeDivisionLabel(getCell('divisi'))
      : '';

    if (!employeeName && !employeeId && !attendanceMonth) {
      continue;
    }

    rawRecords.push({
      id: `${employeeId || employeeName}-${attendanceMonth}-${shift}-${i}`,
      employeeName: employeeName || 'Tanpa Nama',
      employeeId: employeeId || '-',
      attendanceMonth: attendanceMonth || '-',
      shift,
      category: hasDivisiColumn
        ? rawDiv || 'Lainnya'
        : categorizeShift(shift),
      sheet1Division: hasDivisiColumn ? rawDiv : undefined,
      divisionCode: rawDiv || undefined,
      categorySource: hasDivisiColumn ? 'sheet1-divisi' : 'shift-fallback',
      onTime: toNumber(getCell('onTime')),
      lateIn: toNumber(getCell('lateIn')),
      earlyOut: toNumber(getCell('earlyOut')),
      missingHoursLateIn: toNumber(getCell('missingHoursLateIn')),
      missingHoursEarlyOut: toNumber(getCell('missingHoursEarlyOut')),
    });
  }

  const records = hasDivisiColumn
    ? applySheet1DivisiCategories(rawRecords).records
    : rawRecords;

  return { records, matchedColumns, missingColumns, hasDivisiColumn };
}

export function parseWorkbookBuffer(buffer: ArrayBuffer): {
  sheetNames: string[];
  getRowsForSheet: (sheetName: string) => unknown[][];
} {
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheetNames = workbook.SheetNames;

  const getRowsForSheet = (sheetName: string): unknown[][] => {
    const target = workbook.Sheets[sheetName];
    if (!target) return [];
    return XLSX.utils.sheet_to_json(target, { header: 1, defval: '' }) as unknown[][];
  };

  return { sheetNames, getRowsForSheet };
}

export function exportRankingsToXlsx(
  rankings: EmployeeRankingItem[],
  label = 'Rangking_Karyawan'
): void {
  const dateStamp = new Date().toISOString().slice(0, 10);
  const rows = rankings.map((r) => ({
    Peringkat: r.rank,
    'Employee Name': r.employeeName,
    'Employee ID': r.employeeId,
    Kategori: r.category,
    'Kode Divisi': r.divisionCode || '-',
    'Nama Jabatan': r.jobTitle || '-',
    Shift: r.shift,
    'Jumlah Bulan': r.monthsCount,
    'On Time': r.onTime,
    'Late in': r.lateIn,
    'Early out': r.earlyOut,
    'Missing hours Late in': r.missingHoursLateIn,
    'Missing hours Early out': r.missingHoursEarlyOut,
    'Total Missing Hours': r.totalMissingHours,
    'On-Time Rate (%)': Number(r.onTimeRate.toFixed(1)),
  }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Rangking Karyawan');
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([out], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBlobDownload(blob, `${label}_${dateStamp}.xlsx`);
}

export function generateExportArtifact(
  records: AttendanceRecord[],
  format: ExportFormat,
  baseFileName = 'Laporan_Presensi',
  filterSummary?: string
): { blob: Blob; filename: string; mimeType: string } {
  if (format === 'pdf') {
    return generateAttendancePdfBlob(records, {
      baseFileName,
      filterSummary,
    });
  }

  const dateStamp = new Date().toISOString().slice(0, 10);

  const rawRows = records.map((r) => ({
    'Employee Name': r.employeeName,
    'Employee ID': r.employeeId,
    'Attendance Month': r.attendanceMonth,
    Kategori: r.category,
    'Kode Divisi': r.divisionCode || '-',
    'Nama Jabatan': r.jobTitle || '-',
    Shift: r.shift,
    'On Time': r.onTime,
    'Late in': r.lateIn,
    'Early out': r.earlyOut,
    'Missing hours Late in': r.missingHoursLateIn,
    'Missing hours Early out': r.missingHoursEarlyOut,
  }));

  if (format === 'csv') {
    const ws = XLSX.utils.json_to_sheet(rawRows);
    const csv = XLSX.utils.sheet_to_csv(ws);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    return {
      blob,
      filename: `${baseFileName}_${dateStamp}.csv`,
      mimeType: 'text/csv',
    };
  }

  const wb = XLSX.utils.book_new();
  const wsRaw = XLSX.utils.json_to_sheet(rawRows);
  XLSX.utils.book_append_sheet(wb, wsRaw, 'Data Presensi');

  if (format === 'xlsx-summary') {
    const rankings = computeEmployeeRankings(records, 'discipline').map((r) => ({
      Peringkat: r.rank,
      'Employee Name': r.employeeName,
      'Employee ID': r.employeeId,
      Kategori: r.category,
      'Kode Divisi': r.divisionCode || '-',
      'Nama Jabatan': r.jobTitle || '-',
      Shift: r.shift,
      'Jumlah Bulan': r.monthsCount,
      'Total On Time': r.onTime,
      'Total Late in': r.lateIn,
      'Total Early out': r.earlyOut,
      'Missing hours Late in': r.missingHoursLateIn,
      'Missing hours Early out': r.missingHoursEarlyOut,
      'On-Time Rate (%)': Number(r.onTimeRate.toFixed(1)),
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rankings), 'Rangking Karyawan');

    const catMap = new Map<
      ShiftCategory,
      {
        category: ShiftCategory;
        records: number;
        onTime: number;
        lateIn: number;
        earlyOut: number;
        missingHours: number;
      }
    >();
    records.forEach((r) => {
      const c = catMap.get(r.category) ?? {
        category: r.category,
        records: 0,
        onTime: 0,
        lateIn: 0,
        earlyOut: 0,
        missingHours: 0,
      };
      c.records += 1;
      c.onTime += r.onTime;
      c.lateIn += r.lateIn;
      c.earlyOut += r.earlyOut;
      c.missingHours += r.missingHoursLateIn + r.missingHoursEarlyOut;
      catMap.set(r.category, c);
    });
    const catSummary = Array.from(catMap.values()).map((c) => {
      const total = c.onTime + c.lateIn + c.earlyOut;
      return {
        Kategori: c.category,
        'Jumlah Data': c.records,
        'On Time': c.onTime,
        'Late in': c.lateIn,
        'Early out': c.earlyOut,
        'Total Missing Hours': c.missingHours,
        'On-Time Rate (%)': total > 0 ? Number(((c.onTime / total) * 100).toFixed(1)) : 0,
      };
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(catSummary), 'Ringkasan Kategori');

    const shiftMap = new Map<
      string,
      {
        shift: string;
        category: ShiftCategory;
        records: number;
        onTime: number;
        lateIn: number;
        earlyOut: number;
        missingHours: number;
      }
    >();
    records.forEach((r) => {
      const s = shiftMap.get(r.shift) ?? {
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
      shiftMap.set(r.shift, s);
    });

    const shiftSummary = Array.from(shiftMap.values()).map((s) => {
      const total = s.onTime + s.lateIn + s.earlyOut;
      return {
        Shift: s.shift,
        Kategori: s.category,
        'Jumlah Data': s.records,
        'On Time': s.onTime,
        'Late in': s.lateIn,
        'Early out': s.earlyOut,
        'Total Missing Hours': s.missingHours,
        'On-Time Rate (%)': total > 0 ? Number(((s.onTime / total) * 100).toFixed(1)) : 0,
      };
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(shiftSummary), 'Ringkasan Shift');
  }

  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const mimeType =
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const blob = new Blob([out], { type: mimeType });
  const suffix = format === 'xlsx-summary' ? 'Ringkasan' : 'Data';

  return {
    blob,
    filename: `${baseFileName}_${suffix}_${dateStamp}.xlsx`,
    mimeType,
  };
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadAttendanceTemplate(): void {
  const sampleTemplate = [
    {
      'Employee Name': 'Helmi Nursirwan',
      'Employee ID': '17.0703',
      'Attendance Month': 'September 2026',
      Shift: 'Pembina Asrama (16:00 - 07:00)',
      'On Time': 29,
      'Late in': 0,
      'Early out': 0,
      'Missing hours Late in': 0,
      'Missing hours Early out': 0,
      DIVISI: 'WKS Bidang Keasramaan',
    },
    {
      'Employee Name': 'Ahmad Kamaluddin Afif',
      'Employee ID': '17.0704',
      'Attendance Month': 'July 2026',
      Shift: 'Office (07:30 - 16:30)',
      'On Time': 23,
      'Late in': 0,
      'Early out': 0,
      'Missing hours Late in': 0,
      'Missing hours Early out': 0,
      DIVISI: 'Akademik',
    },
    {
      'Employee Name': 'Bagus Arta Wijaya',
      'Employee ID': '26.06.151',
      'Attendance Month': 'July 2026',
      Shift: 'Office (07:30 - 16:30)',
      'On Time': 23,
      'Late in': 0,
      'Early out': 3,
      'Missing hours Late in': 0,
      'Missing hours Early out': 8,
      DIVISI: '',
    },
  ];
  const directorySheet = [
    {
      NIP: '17.1227',
      'Nama Lengkap': 'Siswadi Dinianto',
      Email: 'ndorosis@gmail.com',
      Telepon: '081573401438',
      'Kode Divisi': 'Akademik',
      'Nama Jabatan': 'WKS Bidang Kurikulum',
      Status: 'Aktif',
    },
    {
      NIP: '17.0704',
      'Nama Lengkap': 'Ahmad Kamaluddin Afif',
      Email: 'kamal2015go@gmail.com',
      Telepon: '082211889151',
      'Kode Divisi': 'Akademik',
      'Nama Jabatan': 'Kepala Sekolah',
      Status: 'Aktif',
    },
    {
      NIP: '17.0703',
      'Nama Lengkap': 'Helmi Nursirwan',
      Email: 'helmipasda2@gmail.com',
      Telepon: '08561129964',
      'Kode Divisi': 'Asrama',
      'Nama Jabatan': 'WKS Bidang Keasramaan',
      Status: 'Aktif',
    },
    {
      NIP: '26.06.151',
      'Nama Lengkap': 'Bagus Arta Wijaya',
      Email: 'bagus@example.com',
      Telepon: '081234567890',
      'Kode Divisi': 'Operasional',
      'Nama Jabatan': 'Staf Operasional',
      Status: 'Aktif',
    },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sampleTemplate), 'Presensi');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(directorySheet), 'Master Karyawan');
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([out], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBlobDownload(blob, 'Template_Presensi_Karyawan.xlsx');
}
