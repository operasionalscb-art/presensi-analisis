export type ShiftCategory = string;

export const DEFAULT_SHIFT_CATEGORIES: ShiftCategory[] = [
  'Akademik / Guru',
  'Asrama',
  'Operasional',
];

export interface EmployeeDirectoryEntry {
  nip: string;
  fullName: string;
  email?: string;
  phone?: string;
  divisionCode: string;
  jobTitle: string;
  status: string;
  mappedCategory: ShiftCategory;
}

export interface AttendanceRecord {
  id: string;
  employeeName: string;
  employeeId: string;
  attendanceMonth: string;
  shift: string;
  category: ShiftCategory;
  sheet1Division?: string;
  divisionCode?: string;
  jobTitle?: string;
  employmentStatus?: string;
  categorySource: 'sheet1-divisi' | 'sheet-directory' | 'shift-fallback';
  onTime: number;
  lateIn: number;
  earlyOut: number;
  missingHoursLateIn: number;
  missingHoursEarlyOut: number;
}

export interface EmployeeRankingItem {
  rank: number;
  employeeId: string;
  employeeName: string;
  category: ShiftCategory;
  divisionCode?: string;
  jobTitle?: string;
  shift: string;
  monthsCount: number;
  onTime: number;
  lateIn: number;
  earlyOut: number;
  missingHoursLateIn: number;
  missingHoursEarlyOut: number;
  totalMissingHours: number;
  onTimeRate: number;
  disciplineScore: number;
}

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
  webViewLink?: string;
}

export interface SheetTab {
  sheetId: number;
  title: string;
}

export interface CategoryDirectorySource {
  kind?: 'sheet1-divisi' | 'sheet-directory';
  fileName: string;
  sheetName: string;
  entryCount: number;
  matchedRecordCount: number;
}

export interface ConnectedSource {
  type: 'gdrive' | 'local';
  fileId?: string;
  fileName: string;
  mimeType: string;
  sheetName?: string;
  availableSheets: string[];
  hasDivisiColumn?: boolean;
  lastSyncedAt: string;
  rowCount: number;
  directorySource?: CategoryDirectorySource | null;
}

export type ExportFormat = 'xlsx-summary' | 'xlsx-raw' | 'csv' | 'pdf';

export interface AutoExportConfig {
  enabled: boolean;
  format: ExportFormat;
  trigger: 'on-sync' | 'interval-5m' | 'interval-15m';
  destination: 'download' | 'gdrive';
  lastExportedAt: string | null;
  exportCount: number;
}

export interface FilterState {
  search: string;
  category: 'all' | ShiftCategory;
  month: string;
  shift: string;
  discipline: 'all' | 'perfect' | 'has-issues';
  selectedEmployeeId: string | null;
}

export type DashboardSection =
  | 'overview'
  | 'charts'
  | 'ranking'
  | 'table'
  | 'export';
