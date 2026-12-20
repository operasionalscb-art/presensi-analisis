import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Award,
  BarChart3,
  Download,
  FileSpreadsheet,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Table2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type {
  AttendanceRecord,
  AutoExportConfig,
  CategoryDirectorySource,
  ConnectedSource,
  DashboardSection,
  DriveFileItem,
  EmployeeDirectoryEntry,
  ExportFormat,
  FilterState,
} from './types/attendance';
import {
  formatAuthErrorMessage,
  googleSignIn,
  initAuth,
  logout,
} from './services/googleAuth';
import {
  AuthExpiredError,
  downloadDriveFileBinary,
  getSpreadsheetMetadata,
  getSpreadsheetSheetValues,
  GOOGLE_SHEET_MIME,
  uploadReportToDrive,
} from './services/googleDrive';
import {
  applyDirectoryCategories,
  applySheet1DivisiCategories,
  downloadAttendanceTemplate,
  generateExportArtifact,
  parseMatrixToAttendanceRecords,
  parseMatrixToDirectoryEntries,
  parseWorkbookBuffer,
  triggerBlobDownload,
} from './utils/attendanceParser';
import { SignedOutConnect } from './components/SignedOutConnect';
import { DriveBrowserModal } from './components/DriveBrowserModal';
import { AttendanceInfographics } from './components/AttendanceInfographics';
import { InteractiveCharts } from './components/InteractiveCharts';
import { AttendanceTable } from './components/AttendanceTable';
import {
  AutoExportPanel,
  type ExportHistoryItem,
} from './components/AutoExportPanel';
import { ConfirmDriveUploadModal } from './components/ConfirmDriveUploadModal';
import { EmployeeDetailDrawer } from './components/EmployeeDetailDrawer';
import { GlobalFilterBar } from './components/GlobalFilterBar';
import { EmployeeRanking } from './components/EmployeeRanking';

const DEFAULT_FILTERS: FilterState = {
  search: '',
  category: 'all',
  month: 'all',
  shift: 'all',
  discipline: 'all',
  selectedEmployeeId: null,
};

function formatTimeNow(): string {
  return new Date().toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export default function App() {
  // Auth state
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Navigation & UI state
  const [activeSection, setActiveSection] =
    useState<DashboardSection>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isDriveModalOpen, setIsDriveModalOpen] = useState(false);
  const [driveModalMode, setDriveModalMode] = useState<'attendance' | 'directory'>('attendance');

  // Data state (never seeded with fake data)
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [directoryEntries, setDirectoryEntries] = useState<EmployeeDirectoryEntry[]>([]);
  const [directorySource, setDirectorySource] = useState<CategoryDirectorySource | null>(null);
  const [source, setSource] = useState<ConnectedSource | null>(null);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [columnWarning, setColumnWarning] = useState<string | null>(null);
  const [localWorkbookCache, setLocalWorkbookCache] = useState<{
    getRowsForSheet: (sheetName: string) => unknown[][];
  } | null>(null);

  // Filtering & Inspection
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [inspectedEmployeeId, setInspectedEmployeeId] = useState<string | null>(
    null
  );

  // Auto-Sync & Auto-Export
  const [autoSyncSeconds, setAutoSyncSeconds] = useState<number>(0); // 0 = manual, 60 = 1m, 300 = 5m
  const [autoExportConfig, setAutoExportConfig] = useState<AutoExportConfig>({
    enabled: false,
    format: 'xlsx-summary',
    trigger: 'on-sync',
    destination: 'download',
    lastExportedAt: null,
    exportCount: 0,
  });
  const [exportHistory, setExportHistory] = useState<ExportHistoryItem[]>([]);

  // Google Drive Upload Confirmation Modal
  const [pendingUploadFormat, setPendingUploadFormat] =
    useState<ExportFormat | null>(null);
  const [isUploadingToDrive, setIsUploadingToDrive] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const localInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (searchInputRef.current) {
        e.preventDefault();
        searchInputRef.current.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 4000);
    return () => clearTimeout(t);
  }, [toastMessage]);

  const resetWorkspaceState = useCallback(() => {
    setRecords([]);
    setDirectoryEntries([]);
    setDirectorySource(null);
    setLocalWorkbookCache(null);
    setSource(null);
    setFilters(DEFAULT_FILTERS);
    setInspectedEmployeeId(null);
    setPendingUploadFormat(null);
    setDataError(null);
    setColumnWarning(null);
    setExportHistory([]);
  }, []);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      if (result) {
        setToken(result.accessToken);
        setUser(result.user);
        setNeedsAuth(false);
      }
    } catch (err) {
      setAuthNotice(formatAuthErrorMessage(err));
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSwitchAccount = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    const previousUid = user?.uid;
    try {
      const result = await googleSignIn();
      if (result) {
        if (result.user.uid !== previousUid) {
          resetWorkspaceState();
        }
        setToken(result.accessToken);
        setUser(result.user);
        setNeedsAuth(false);
        showToast(`Terhubung ke akun ${result.user.email || result.user.displayName || 'Google'}.`);
      }
    } catch (err) {
      const msg = formatAuthErrorMessage(err);
      showToast(msg);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleAuthExpired = useCallback(() => {
    setToken(null);
    setNeedsAuth(true);
    setAuthNotice(
      'Sesi akses Google Drive Anda telah berakhir. Silakan masuk kembali untuk melanjutkan sinkronisasi.'
    );
  }, []);

  const handleSignOut = async () => {
    await logout();
    resetWorkspaceState();
    setAuthNotice(null);
    setNeedsAuth(true);
  };

  // Filtered records calculation
  const filteredRecords = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    return records.filter((r) => {
      if (q) {
        const matchName = r.employeeName.toLowerCase().includes(q);
        const matchId = r.employeeId.toLowerCase().includes(q);
        const matchShift = r.shift.toLowerCase().includes(q);
        const matchCat = r.category.toLowerCase().includes(q);
        const matchDiv = (r.divisionCode ?? '').toLowerCase().includes(q);
        const matchJob = (r.jobTitle ?? '').toLowerCase().includes(q);
        if (!matchName && !matchId && !matchShift && !matchCat && !matchDiv && !matchJob) {
          return false;
        }
      }
      if (filters.category !== 'all' && r.category !== filters.category) {
        return false;
      }
      if (filters.month !== 'all' && r.attendanceMonth !== filters.month) {
        return false;
      }
      if (filters.shift !== 'all' && r.shift !== filters.shift) {
        return false;
      }
      if (filters.discipline === 'perfect') {
        if (
          r.lateIn > 0 ||
          r.earlyOut > 0 ||
          r.missingHoursLateIn > 0 ||
          r.missingHoursEarlyOut > 0
        ) {
          return false;
        }
      } else if (filters.discipline === 'has-issues') {
        if (
          r.lateIn === 0 &&
          r.earlyOut === 0 &&
          r.missingHoursLateIn === 0 &&
          r.missingHoursEarlyOut === 0
        ) {
          return false;
        }
      }
      if (
        filters.selectedEmployeeId &&
        r.employeeId !== filters.selectedEmployeeId
      ) {
        return false;
      }
      return true;
    });
  }, [records, filters]);

  const categoryBaseRecords = useMemo(() => {
    if (filters.month === 'all') return records;
    return records.filter((r) => r.attendanceMonth === filters.month);
  }, [records, filters.month]);

  const activeFilterSummary = useMemo(() => {
    const parts: string[] = [];
    if (filters.category !== 'all') parts.push(`Kategori ${filters.category}`);
    if (filters.month !== 'all') parts.push(`Bulan ${filters.month}`);
    if (filters.shift !== 'all') parts.push(`Shift ${filters.shift}`);
    if (filters.discipline === 'perfect') parts.push('Tepat Waktu');
    if (filters.discipline === 'has-issues') parts.push('Ada Deviasi');
    if (filters.selectedEmployeeId) parts.push(`ID ${filters.selectedEmployeeId}`);
    return parts.length > 0 ? parts.join(' · ') : 'Semua Data';
  }, [filters]);

  const executeLocalExport = useCallback(
    (rowsToExport: AttendanceRecord[], format: ExportFormat, isAuto = false) => {
      if (rowsToExport.length === 0) return;
      const baseName = source?.fileName
        ? source.fileName.replace(/\.[^.]+$/, '')
        : 'Laporan_Presensi';
      const artifact = generateExportArtifact(
        rowsToExport,
        format,
        baseName,
        activeFilterSummary
      );
      triggerBlobDownload(artifact.blob, artifact.filename);

      const nowStr = formatTimeNow();
      setAutoExportConfig((prev) => ({
        ...prev,
        lastExportedAt: nowStr,
        exportCount: prev.exportCount + 1,
      }));
      setExportHistory((prev) => [
        {
          id: `${Date.now()}-${Math.random()}`,
          filename: artifact.filename,
          target: 'Perangkat',
          rowCount: rowsToExport.length,
          timestamp: nowStr,
        },
        ...prev.slice(0, 14),
      ]);
      showToast(
        isAuto
          ? `Ekspor otomatis berhasil: ${artifact.filename}`
          : `Berhasil mengunduh ${artifact.filename}`
      );
    },
    [source?.fileName, activeFilterSummary, showToast]
  );

  // Helper to apply directory entries and update source metadata
  const applyDirectoryAndSetRecords = useCallback(
    (
      rawRecords: AttendanceRecord[],
      entries: EmployeeDirectoryEntry[],
      dirInfo: { fileName: string; sheetName: string } | null
    ) => {
      const { records: categorized, matchedCount } = applyDirectoryCategories(
        rawRecords,
        entries
      );
      setRecords(categorized);
      if (dirInfo && entries.length > 0) {
        setDirectoryEntries(entries);
        setDirectorySource({
          fileName: dirInfo.fileName,
          sheetName: dirInfo.sheetName,
          entryCount: entries.length,
          matchedRecordCount: matchedCount,
        });
      }
      return { categorized, matchedCount };
    },
    []
  );

  // Load Google Drive file (Google Sheet or Binary Excel/CSV)
  const loadDriveFile = useCallback(
    async (
      file: DriveFileItem,
      requestedSheetName?: string,
      isAutoSync = false
    ) => {
      if (!token) {
        handleAuthExpired();
        return;
      }
      setIsLoadingData(true);
      setDataError(null);
      setColumnWarning(null);

      try {
        let sheetNames: string[] = [];
        let activeSheet = '';
        let matrix: unknown[][] = [];
        let detectedDirEntries: EmployeeDirectoryEntry[] = [];
        let detectedDirSheet = '';

        if (file.mimeType === GOOGLE_SHEET_MIME) {
          const meta = await getSpreadsheetMetadata(token, file.id);
          sheetNames = meta.sheets.map((s) => s.title);
          if (sheetNames.length === 0) {
            throw new Error('Spreadsheet tidak memiliki tab sheet.');
          }

          // Scan tabs if multiple sheets exist to auto-detect Directory & Attendance tabs
          const sheetMatrices = new Map<string, unknown[][]>();
          if (sheetNames.length > 1 && !requestedSheetName) {
            const fetched = await Promise.all(
              sheetNames.map(async (name) => ({
                name,
                rows: await getSpreadsheetSheetValues(token, file.id, name),
              }))
            );
            fetched.forEach(({ name, rows }) => sheetMatrices.set(name, rows));

            for (const name of sheetNames) {
              const rows = sheetMatrices.get(name) ?? [];
              const dirCheck = parseMatrixToDirectoryEntries(rows);
              if (dirCheck.isValidDirectorySheet && detectedDirEntries.length === 0) {
                detectedDirEntries = dirCheck.entries;
                detectedDirSheet = name;
              } else if (!activeSheet) {
                const attCheck = parseMatrixToAttendanceRecords(rows);
                if (attCheck.records.length > 0) {
                  activeSheet = name;
                }
              }
            }
          } else if (sheetNames.length > 1 && requestedSheetName) {
            // Still scan other tabs for directory sheet if not already matched
            for (const name of sheetNames) {
              if (name === requestedSheetName) continue;
              const rows = await getSpreadsheetSheetValues(token, file.id, name);
              const dirCheck = parseMatrixToDirectoryEntries(rows);
              if (dirCheck.isValidDirectorySheet) {
                detectedDirEntries = dirCheck.entries;
                detectedDirSheet = name;
                break;
              }
            }
          }

          if (!activeSheet) {
            activeSheet =
              requestedSheetName && sheetNames.includes(requestedSheetName)
                ? requestedSheetName
                : sheetNames[0];
          }
          matrix =
            sheetMatrices.get(activeSheet) ??
            (await getSpreadsheetSheetValues(token, file.id, activeSheet));
          setLocalWorkbookCache(null);
        } else {
          const buffer = await downloadDriveFileBinary(token, file.id);
          const parsedBook = parseWorkbookBuffer(buffer);
          sheetNames = parsedBook.sheetNames;
          if (sheetNames.length === 0) {
            throw new Error('File Excel/CSV kosong atau tidak terbaca.');
          }

          if (sheetNames.length > 1) {
            for (const name of sheetNames) {
              if (requestedSheetName && name === requestedSheetName) continue;
              const rows = parsedBook.getRowsForSheet(name);
              const dirCheck = parseMatrixToDirectoryEntries(rows);
              if (dirCheck.isValidDirectorySheet && detectedDirEntries.length === 0) {
                detectedDirEntries = dirCheck.entries;
                detectedDirSheet = name;
              } else if (!requestedSheetName && !activeSheet) {
                const attCheck = parseMatrixToAttendanceRecords(rows);
                if (attCheck.records.length > 0) {
                  activeSheet = name;
                }
              }
            }
          }

          if (!activeSheet) {
            activeSheet =
              requestedSheetName && sheetNames.includes(requestedSheetName)
                ? requestedSheetName
                : sheetNames[0];
          }
          matrix = parsedBook.getRowsForSheet(activeSheet);
          setLocalWorkbookCache({ getRowsForSheet: parsedBook.getRowsForSheet });
        }

        const parsed = parseMatrixToAttendanceRecords(matrix);
        if (parsed.missingColumns.length > 0 && parsed.records.length > 0) {
          setColumnWarning(
            `Sebagian kolom tidak ditemukan secara eksplisit (${parsed.missingColumns.join(
              ', '
            )}). Nilai default 0 diterapkan.`
          );
        }

        const hasExternalDirectory = Boolean(
          directorySource &&
            directorySource.kind !== 'sheet1-divisi' &&
            directorySource.fileName !== file.name &&
            directoryEntries.length > 0
        );

        let finalRecords: AttendanceRecord[] = [];
        let matchedToast = '';

        if (parsed.hasDivisiColumn && !hasExternalDirectory) {
          const applied = applySheet1DivisiCategories(parsed.records);
          finalRecords = applied.records;
          setRecords(finalRecords);
          setDirectoryEntries(detectedDirEntries);
          setDirectorySource({
            kind: 'sheet1-divisi',
            fileName: file.name,
            sheetName: activeSheet,
            entryCount: applied.filledCount,
            matchedRecordCount: applied.filledCount,
          });
          matchedToast = `Kategori dihitung dari kolom DIVISI pada "${activeSheet}" (${applied.filledCount} terisi, ${applied.lainnyaCount} masuk Lainnya).`;
        } else {
          const effectiveEntries = hasExternalDirectory
            ? directoryEntries
            : detectedDirEntries.length > 0
            ? detectedDirEntries
            : directoryEntries;
          const effectiveDirInfo =
            hasExternalDirectory && directorySource
              ? {
                  fileName: directorySource.fileName,
                  sheetName: directorySource.sheetName,
                }
              : detectedDirEntries.length > 0
              ? { fileName: file.name, sheetName: detectedDirSheet }
              : directorySource && directorySource.kind !== 'sheet1-divisi'
              ? {
                  fileName: directorySource.fileName,
                  sheetName: directorySource.sheetName,
                }
              : null;

          const { categorized, matchedCount } = applyDirectoryAndSetRecords(
            parsed.records,
            effectiveEntries,
            effectiveDirInfo
          );
          finalRecords = categorized;
          if (detectedDirEntries.length > 0 && !isAutoSync) {
            matchedToast = `Sheet kategori "${detectedDirSheet}" terdeteksi otomatis (${matchedCount}/${categorized.length} baris cocok).`;
          }
        }

        setSource({
          type: 'gdrive',
          fileId: file.id,
          fileName: file.name,
          mimeType: file.mimeType,
          sheetName: activeSheet,
          availableSheets: sheetNames,
          hasDivisiColumn: parsed.hasDivisiColumn,
          lastSyncedAt: formatTimeNow(),
          rowCount: finalRecords.length,
        });

        if (!isAutoSync) {
          setFilters(DEFAULT_FILTERS);
        }

        if (matchedToast && !isAutoSync) {
          showToast(matchedToast);
        } else if (
          autoExportConfig.enabled &&
          autoExportConfig.trigger === 'on-sync' &&
          finalRecords.length > 0
        ) {
          executeLocalExport(finalRecords, autoExportConfig.format, true);
        } else if (isAutoSync) {
          showToast(`Sinkronisasi otomatis selesai (${finalRecords.length} baris).`);
        }
      } catch (err) {
        if (err instanceof AuthExpiredError) {
          handleAuthExpired();
          return;
        }
        setDataError(
          err instanceof Error
            ? err.message
            : 'Gagal memuat data presensi dari Google Drive.'
        );
      } finally {
        setIsLoadingData(false);
      }
    },
    [
      token,
      handleAuthExpired,
      directoryEntries,
      directorySource,
      applyDirectoryAndSetRecords,
      autoExportConfig.enabled,
      autoExportConfig.trigger,
      autoExportConfig.format,
      executeLocalExport,
      showToast,
    ]
  );

  // Load Local File
  const loadLocalFile = useCallback(
    async (file: File) => {
      setIsLoadingData(true);
      setDataError(null);
      setColumnWarning(null);
      try {
        const buffer = await file.arrayBuffer();
        const parsedBook = parseWorkbookBuffer(buffer);
        const sheetNames = parsedBook.sheetNames;
        if (sheetNames.length === 0) {
          throw new Error('File lokal tidak memiliki sheet yang valid.');
        }

        let activeSheet = '';
        let detectedDirEntries: EmployeeDirectoryEntry[] = [];
        let detectedDirSheet = '';

        if (sheetNames.length > 1) {
          for (const name of sheetNames) {
            const rows = parsedBook.getRowsForSheet(name);
            const dirCheck = parseMatrixToDirectoryEntries(rows);
            if (dirCheck.isValidDirectorySheet && detectedDirEntries.length === 0) {
              detectedDirEntries = dirCheck.entries;
              detectedDirSheet = name;
            } else if (!activeSheet) {
              const attCheck = parseMatrixToAttendanceRecords(rows);
              if (attCheck.records.length > 0) {
                activeSheet = name;
              }
            }
          }
        }
        if (!activeSheet) {
          activeSheet = sheetNames[0];
        }

        const matrix = parsedBook.getRowsForSheet(activeSheet);
        const parsed = parseMatrixToAttendanceRecords(matrix);

        if (parsed.missingColumns.length > 0 && parsed.records.length > 0) {
          setColumnWarning(
            `Sebagian kolom tidak ditemukan secara eksplisit (${parsed.missingColumns.join(
              ', '
            )}).`
          );
        }

        setLocalWorkbookCache({ getRowsForSheet: parsedBook.getRowsForSheet });

        let finalRecords: AttendanceRecord[] = [];
        if (parsed.hasDivisiColumn) {
          const applied = applySheet1DivisiCategories(parsed.records);
          finalRecords = applied.records;
          setRecords(finalRecords);
          setDirectoryEntries(detectedDirEntries);
          setDirectorySource({
            kind: 'sheet1-divisi',
            fileName: file.name,
            sheetName: activeSheet,
            entryCount: applied.filledCount,
            matchedRecordCount: applied.filledCount,
          });
          showToast(
            `Kategori dihitung dari kolom DIVISI pada "${activeSheet}" (${applied.filledCount} terisi, ${applied.lainnyaCount} masuk Lainnya).`
          );
        } else {
          const effectiveEntries =
            detectedDirEntries.length > 0 ? detectedDirEntries : directoryEntries;
          const effectiveDirInfo =
            detectedDirEntries.length > 0
              ? { fileName: file.name, sheetName: detectedDirSheet }
              : directorySource && directorySource.kind !== 'sheet1-divisi'
              ? {
                  fileName: directorySource.fileName,
                  sheetName: directorySource.sheetName,
                }
              : null;

          const { categorized, matchedCount } = applyDirectoryAndSetRecords(
            parsed.records,
            effectiveEntries,
            effectiveDirInfo
          );
          finalRecords = categorized;

          if (detectedDirEntries.length > 0) {
            showToast(
              `Sheet kategori "${detectedDirSheet}" terdeteksi otomatis (${matchedCount}/${categorized.length} baris cocok NIP/Nama).`
            );
          }
        }

        setSource({
          type: 'local',
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          sheetName: activeSheet,
          availableSheets: sheetNames,
          hasDivisiColumn: parsed.hasDivisiColumn,
          lastSyncedAt: formatTimeNow(),
          rowCount: finalRecords.length,
        });
        setFilters(DEFAULT_FILTERS);
      } catch (err) {
        setDataError(
          err instanceof Error ? err.message : 'Gagal membaca file lokal.'
        );
      } finally {
        setIsLoadingData(false);
      }
    },
    [directoryEntries, directorySource, applyDirectoryAndSetRecords, showToast]
  );

  // Load External Category Directory from Google Drive or Local File & Recalculate
  const loadDirectoryFromDrive = useCallback(
    async (file: DriveFileItem) => {
      if (!token) {
        handleAuthExpired();
        return;
      }
      setDataError(null);

      let foundEntries: EmployeeDirectoryEntry[] = [];
      let foundSheet = '';

      if (file.mimeType === GOOGLE_SHEET_MIME) {
        const meta = await getSpreadsheetMetadata(token, file.id);
        for (const tab of meta.sheets) {
          const rows = await getSpreadsheetSheetValues(token, file.id, tab.title);
          const check = parseMatrixToDirectoryEntries(rows);
          if (check.isValidDirectorySheet) {
            foundEntries = check.entries;
            foundSheet = tab.title;
            break;
          }
        }
      } else {
        const buffer = await downloadDriveFileBinary(token, file.id);
        const parsedBook = parseWorkbookBuffer(buffer);
        for (const name of parsedBook.sheetNames) {
          const rows = parsedBook.getRowsForSheet(name);
          const check = parseMatrixToDirectoryEntries(rows);
          if (check.isValidDirectorySheet) {
            foundEntries = check.entries;
            foundSheet = name;
            break;
          }
        }
      }

      if (foundEntries.length === 0) {
        throw new Error(
          'Tidak ditemukan sheet dengan kolom NIP / Nama Lengkap dan Kode Divisi / Nama Jabatan pada file ini.'
        );
      }

      const { categorized, matchedCount } = applyDirectoryAndSetRecords(
        records,
        foundEntries,
        { fileName: file.name, sheetName: foundSheet }
      );
      setFilters((prev) => ({ ...prev, category: 'all', shift: 'all' }));
      showToast(
        `Kategori & data dihitung ulang sesuai Kode Divisi "${file.name}" (${foundSheet}): ${matchedCount}/${categorized.length} baris cocok.`
      );
    },
    [token, handleAuthExpired, records, applyDirectoryAndSetRecords, showToast]
  );

  const loadDirectoryFromLocal = useCallback(
    async (file: File) => {
      setDataError(null);
      const buffer = await file.arrayBuffer();
      const parsedBook = parseWorkbookBuffer(buffer);
      let foundEntries: EmployeeDirectoryEntry[] = [];
      let foundSheet = '';

      for (const name of parsedBook.sheetNames) {
        const rows = parsedBook.getRowsForSheet(name);
        const check = parseMatrixToDirectoryEntries(rows);
        if (check.isValidDirectorySheet) {
          foundEntries = check.entries;
          foundSheet = name;
          break;
        }
      }

      if (foundEntries.length === 0) {
        throw new Error(
          'Tidak ditemukan sheet dengan kolom NIP / Nama Lengkap dan Kode Divisi / Nama Jabatan pada file ini.'
        );
      }

      const { categorized, matchedCount } = applyDirectoryAndSetRecords(
        records,
        foundEntries,
        { fileName: file.name, sheetName: foundSheet }
      );
      setFilters((prev) => ({ ...prev, category: 'all', shift: 'all' }));
      showToast(
        `Kategori & data dihitung ulang sesuai Kode Divisi "${file.name}" (${foundSheet}): ${matchedCount}/${categorized.length} baris cocok.`
      );
    },
    [records, applyDirectoryAndSetRecords, showToast]
  );

  // Switch Category Sheet within current workbook (Sheet 1 DIVISI, Sheet 2 Directory, or Shift fallback)
  const handleSwitchDirectorySheet = async (sheetName: string) => {
    if (!source) return;
    if (sheetName === '__sheet1_divisi__') {
      const applied = applySheet1DivisiCategories(records);
      setRecords(applied.records);
      setDirectorySource({
        kind: 'sheet1-divisi',
        fileName: source.fileName,
        sheetName: source.sheetName || 'Sheet1',
        entryCount: applied.filledCount,
        matchedRecordCount: applied.filledCount,
      });
      setFilters((prev) => ({ ...prev, category: 'all', shift: 'all' }));
      showToast(
        `Kategori dihitung ulang dari kolom DIVISI (${applied.filledCount} terisi, ${applied.lainnyaCount} Lainnya).`
      );
      return;
    }

    if (sheetName === '__shift_fallback__') {
      setDirectoryEntries([]);
      setDirectorySource(null);
      applyDirectoryAndSetRecords(records, [], null);
      setFilters((prev) => ({ ...prev, category: 'all', shift: 'all' }));
      showToast('Kategori dihitung ulang menggunakan kolom Shift.');
      return;
    }

    setIsLoadingData(true);
    try {
      let rows: unknown[][] = [];
      if (source.type === 'gdrive' && source.fileId && token) {
        if (source.mimeType === GOOGLE_SHEET_MIME) {
          rows = await getSpreadsheetSheetValues(token, source.fileId, sheetName);
        } else if (localWorkbookCache) {
          rows = localWorkbookCache.getRowsForSheet(sheetName);
        }
      } else if (localWorkbookCache) {
        rows = localWorkbookCache.getRowsForSheet(sheetName);
      }

      const check = parseMatrixToDirectoryEntries(rows);
      if (!check.isValidDirectorySheet) {
        setDataError(
          `Tab "${sheetName}" tidak memiliki kolom NIP/Nama dan Kode Divisi/Nama Jabatan.`
        );
        return;
      }

      const { categorized, matchedCount } = applyDirectoryAndSetRecords(
        records,
        check.entries,
        { fileName: source.fileName, sheetName }
      );
      setFilters((prev) => ({ ...prev, category: 'all', shift: 'all' }));
      showToast(
        `Kategori & data dihitung ulang sesuai Kode Divisi "${sheetName}": ${matchedCount}/${categorized.length} baris cocok.`
      );
    } catch (err) {
      if (err instanceof AuthExpiredError) {
        handleAuthExpired();
        return;
      }
      setDataError(
        err instanceof Error ? err.message : 'Gagal membaca sheet kategori.'
      );
    } finally {
      setIsLoadingData(false);
    }
  };

  // Switch Attendance Sheet Tab
  const handleSwitchSheet = async (newSheet: string) => {
    if (!source || newSheet === source.sheetName) return;

    if (source.type === 'gdrive' && source.fileId) {
      await loadDriveFile(
        {
          id: source.fileId,
          name: source.fileName,
          mimeType: source.mimeType,
        },
        newSheet
      );
    } else if (localWorkbookCache) {
      const matrix = localWorkbookCache.getRowsForSheet(newSheet);
      const parsed = parseMatrixToAttendanceRecords(matrix);
      let finalRecords: AttendanceRecord[] = [];

      if (parsed.hasDivisiColumn) {
        const applied = applySheet1DivisiCategories(parsed.records);
        finalRecords = applied.records;
        setRecords(finalRecords);
        setDirectorySource({
          kind: 'sheet1-divisi',
          fileName: source.fileName,
          sheetName: newSheet,
          entryCount: applied.filledCount,
          matchedRecordCount: applied.filledCount,
        });
      } else {
        const { categorized } = applyDirectoryAndSetRecords(
          parsed.records,
          directoryEntries,
          directorySource && directorySource.kind !== 'sheet1-divisi'
            ? {
                fileName: directorySource.fileName,
                sheetName: directorySource.sheetName,
              }
            : null
        );
        finalRecords = categorized;
      }

      setSource({
        ...source,
        sheetName: newSheet,
        hasDivisiColumn: parsed.hasDivisiColumn,
        lastSyncedAt: formatTimeNow(),
        rowCount: finalRecords.length,
      });
      setFilters(DEFAULT_FILTERS);
    }
  };

  // Manual Refresh
  const handleManualSync = async () => {
    if (!source || source.type !== 'gdrive' || !source.fileId) return;
    await loadDriveFile(
      {
        id: source.fileId,
        name: source.fileName,
        mimeType: source.mimeType,
      },
      source.sheetName,
      false
    );
    showToast('Data Google Drive berhasil disinkronkan.');
  };

  // Auto-Sync Timer
  useEffect(() => {
    if (
      autoSyncSeconds <= 0 ||
      !source ||
      source.type !== 'gdrive' ||
      !source.fileId ||
      !token
    ) {
      return;
    }
    const interval = setInterval(() => {
      loadDriveFile(
        {
          id: source.fileId!,
          name: source.fileName,
          mimeType: source.mimeType,
        },
        source.sheetName,
        true
      );
    }, autoSyncSeconds * 1000);
    return () => clearInterval(interval);
  }, [autoSyncSeconds, source, token, loadDriveFile]);

  // Scheduled Interval Auto-Export Timer (5m / 15m)
  useEffect(() => {
    if (
      !autoExportConfig.enabled ||
      autoExportConfig.trigger === 'on-sync' ||
      filteredRecords.length === 0
    ) {
      return;
    }
    const ms =
      autoExportConfig.trigger === 'interval-5m' ? 5 * 60 * 1000 : 15 * 60 * 1000;
    const timer = setInterval(() => {
      executeLocalExport(filteredRecords, autoExportConfig.format, true);
    }, ms);
    return () => clearInterval(timer);
  }, [
    autoExportConfig.enabled,
    autoExportConfig.trigger,
    autoExportConfig.format,
    filteredRecords,
    executeLocalExport,
  ]);

  // Confirm & Execute Drive Upload
  const pendingUploadArtifact = useMemo(() => {
    if (!pendingUploadFormat) return null;
    const baseName = source?.fileName
      ? source.fileName.replace(/\.[^.]+$/, '')
      : 'Laporan_Presensi';
    return generateExportArtifact(
      filteredRecords,
      pendingUploadFormat,
      baseName,
      activeFilterSummary
    );
  }, [pendingUploadFormat, filteredRecords, source?.fileName, activeFilterSummary]);

  const handleConfirmDriveUpload = async () => {
    if (!pendingUploadArtifact || !token) return;
    setIsUploadingToDrive(true);
    try {
      const uploaded = await uploadReportToDrive(
        token,
        pendingUploadArtifact.filename,
        pendingUploadArtifact.blob,
        pendingUploadArtifact.mimeType
      );
      const nowStr = formatTimeNow();
      setExportHistory((prev) => [
        {
          id: uploaded.id,
          filename: uploaded.name,
          target: 'Google Drive',
          rowCount: filteredRecords.length,
          timestamp: nowStr,
          webViewLink: uploaded.webViewLink,
        },
        ...prev.slice(0, 14),
      ]);
      setPendingUploadFormat(null);
      showToast(`Laporan tersimpan di Google Drive: ${uploaded.name}`);
    } catch (err) {
      if (err instanceof AuthExpiredError) {
        setPendingUploadFormat(null);
        handleAuthExpired();
        return;
      }
      setDataError(
        err instanceof Error
          ? err.message
          : 'Gagal mengunggah laporan ke Google Drive.'
      );
    } finally {
      setIsUploadingToDrive(false);
    }
  };

  if (isCheckingAuth) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-slate-500 text-sm">
          <div className="w-7 h-7 border-2 border-slate-300 border-t-sky-600 rounded-full animate-spin" />
          <span>Memeriksa sesi Google Drive...</span>
        </div>
      </div>
    );
  }

  if (needsAuth || !token) {
    return (
      <SignedOutConnect
        onSignIn={handleLogin}
        isSigningIn={isLoggingIn}
        notice={authNotice}
      />
    );
  }

  const sectionLabels: Record<DashboardSection, string> = {
    overview: 'Ringkasan & Infografis',
    charts: 'Grafik Interaktif',
    ranking: 'Rangking Karyawan',
    table: 'Tabel Data Presensi',
    export: 'Ekspor Data Otomatis',
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex">
      {/* Desktop Sidebar (248px / 72px collapsible) */}
      <aside
        className={`hidden lg:flex shrink-0 bg-white border-r border-slate-200 flex-col justify-between sticky top-0 h-screen no-print transition-all duration-200 ${
          sidebarCollapsed ? 'w-[72px]' : 'w-[248px]'
        }`}
      >
        <div className="p-4 space-y-6">
          <div className="flex items-center justify-between gap-2 px-1">
            {!sidebarCollapsed && (
              <div className="font-display text-lg font-bold tracking-tight text-slate-900 truncate">
                Presensi Analytics
              </div>
            )}
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              title={sidebarCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
              aria-label={sidebarCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer mx-auto lg:mx-0"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          </div>

          <nav className="space-y-1">
            {(
              [
                { id: 'overview', label: 'Ringkasan Lengkap', Icon: LayoutDashboard },
                { id: 'charts', label: 'Grafik Interaktif', Icon: BarChart3 },
                { id: 'ranking', label: 'Rangking Karyawan', Icon: Award },
                { id: 'table', label: 'Tabel Presensi', Icon: Table2 },
                { id: 'export', label: 'Ekspor Otomatis', Icon: Download },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                title={sidebarCollapsed ? label : undefined}
                onClick={() => setActiveSection(id)}
                className={`w-full px-3 py-2.5 rounded-lg text-sm font-medium flex items-center gap-3 transition-colors cursor-pointer whitespace-nowrap ${
                  sidebarCollapsed ? 'justify-center' : ''
                } ${
                  activeSection === id
                    ? 'bg-sky-50 text-sky-700 font-semibold'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!sidebarCollapsed && <span>{label}</span>}
              </button>
            ))}
          </nav>

          <div className="pt-4 border-t border-slate-100 space-y-2">
            {!sidebarCollapsed && (
              <div className="px-2 text-[11px] font-semibold text-slate-400">
                Sumber Google Drive
              </div>
            )}
            <button
              type="button"
              title={
                sidebarCollapsed
                  ? source
                    ? 'Ganti File Drive'
                    : 'Pilih File Drive'
                  : undefined
              }
              onClick={() => {
                setDriveModalMode('attendance');
                setIsDriveModalOpen(true);
              }}
              className={`w-full px-3 py-2.5 rounded-lg text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 hover:bg-slate-100 flex items-center gap-2 transition-colors cursor-pointer ${
                sidebarCollapsed ? 'justify-center' : ''
              }`}
            >
              <FolderOpen className="w-4 h-4 text-sky-600 shrink-0" />
              {!sidebarCollapsed && (
                <span className="truncate">
                  {source ? 'Ganti File Drive' : 'Pilih File Drive'}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* User Footer */}
        <div className="p-4 border-t border-slate-200 space-y-2">
          {!sidebarCollapsed && (
            <div className="px-2 pb-1">
              <div className="text-xs font-semibold text-slate-900 truncate">
                {user?.displayName || 'Pengguna Google'}
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {user?.email}
              </div>
            </div>
          )}
          <button
            type="button"
            disabled={isLoggingIn}
            title={sidebarCollapsed ? 'Ganti Akun Google' : undefined}
            onClick={handleSwitchAccount}
            className={`w-full px-3 py-2 rounded-lg text-xs font-medium text-slate-600 hover:text-sky-700 hover:bg-sky-50 flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50 ${
              sidebarCollapsed ? 'justify-center' : ''
            }`}
          >
            <Users className="w-3.5 h-3.5 shrink-0" />
            {!sidebarCollapsed && <span>Ganti Akun Google</span>}
          </button>
          <button
            type="button"
            title={sidebarCollapsed ? 'Keluar Akun' : undefined}
            onClick={handleSignOut}
            className={`w-full px-3 py-2 rounded-lg text-xs font-medium text-slate-600 hover:text-rose-700 hover:bg-rose-50 flex items-center gap-2 transition-colors cursor-pointer ${
              sidebarCollapsed ? 'justify-center' : ''
            }`}
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            {!sidebarCollapsed && <span>Keluar Akun</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden bg-slate-900/40 flex no-print">
          <div className="w-64 bg-white h-full border-r border-slate-200 p-5 flex flex-col justify-between">
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <span className="font-display text-base font-bold text-slate-900">
                  Presensi Analytics
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 text-slate-500 rounded-lg hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <nav className="space-y-1">
                {(
                  [
                    'overview',
                    'charts',
                    'ranking',
                    'table',
                    'export',
                  ] as DashboardSection[]
                ).map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => {
                        setActiveSection(sec);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full px-3 py-2.5 rounded-lg text-sm font-medium text-left ${
                        activeSection === sec
                          ? 'bg-sky-50 text-sky-700 font-semibold'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {sectionLabels[sec]}
                    </button>
                  )
                )}
              </nav>
            </div>
            <div className="space-y-2">
              <button
                type="button"
                disabled={isLoggingIn}
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleSwitchAccount();
                }}
                className="w-full px-3 py-2 text-xs font-medium text-sky-700 bg-sky-50 rounded-lg text-left disabled:opacity-50"
              >
                Ganti Akun Google
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full px-3 py-2 text-xs font-medium text-rose-700 bg-rose-50 rounded-lg text-left"
              >
                Keluar Akun
              </button>
            </div>
          </div>
          <div
            className="flex-1"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract (Breadcrumbs left, primary CTA right) */}
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-6 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:bg-slate-100 rounded-lg"
              aria-label="Buka menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-display font-semibold text-slate-900 whitespace-nowrap">
                Dashboard Presensi
              </span>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="text-slate-600 truncate">
                {sectionLabels[activeSection]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                setDriveModalMode('attendance');
                setIsDriveModalOpen(true);
              }}
              className="h-9 px-4 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>{source ? 'Ganti File Drive' : 'Hubungkan File Drive'}</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-6 lg:p-8 max-w-[1440px] w-full mx-auto space-y-6">
          {/* Toast Notification */}
          {toastMessage && (
            <div
              role="status"
              className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white px-4 py-3 rounded-lg shadow-lg text-xs font-medium max-w-sm no-print"
            >
              {toastMessage}
            </div>
          )}

          {/* Error Banner */}
          {dataError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-5 py-4 flex flex-wrap items-center justify-between gap-4 no-print"
            >
              <div className="text-xs text-rose-800">{dataError}</div>
              <button
                type="button"
                onClick={() => setDataError(null)}
                className="text-xs font-semibold text-rose-700 hover:underline cursor-pointer"
              >
                Tutup
              </button>
            </div>
          )}

          {columnWarning && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-5 py-3.5 text-xs text-amber-800 flex items-center justify-between gap-4 no-print">
              <span>{columnWarning}</span>
              <button
                type="button"
                onClick={() => setColumnWarning(null)}
                className="text-xs font-semibold text-amber-900 hover:underline cursor-pointer"
              >
                Tutup
              </button>
            </div>
          )}

          {/* Loading Skeleton when fetching first file */}
          {isLoadingData && records.length === 0 && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-36 bg-white border border-slate-200 rounded-xl animate-pulse"
                  />
                ))}
              </div>
              <div className="h-80 bg-white border border-slate-200 rounded-xl animate-pulse" />
            </div>
          )}

          {/* Real Empty State (No file selected yet) */}
          {!isLoadingData && !source && (
            <div className="bg-white border border-slate-200 rounded-xl p-10 sm:p-14 text-center space-y-6">
              <div className="w-12 h-12 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-center mx-auto">
                <FileSpreadsheet className="w-6 h-6 text-sky-600" />
              </div>
              <div className="max-w-lg mx-auto space-y-2">
                <h2 className="font-display text-xl font-bold text-slate-900">
                  Pilih File Presensi dari Google Drive Anda
                </h2>
                <p className="text-sm text-slate-500 leading-relaxed">
                  Belum ada data presensi yang dimuat. Buka Google Drive untuk memilih file Google Sheets, Excel (.xlsx), atau CSV dengan kolom standar presensi karyawan.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setDriveModalMode('attendance');
                    setIsDriveModalOpen(true);
                  }}
                  className="h-10 px-5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <FolderOpen className="w-4 h-4" />
                  Buka Google Drive
                </button>

                <input
                  ref={localInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) await loadLocalFile(f);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => localInputRef.current?.click()}
                  className="h-10 px-4 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  Unggah File Lokal (.xlsx / .csv)
                </button>

                <button
                  type="button"
                  onClick={downloadAttendanceTemplate}
                  className="h-10 px-4 text-xs font-medium text-slate-600 hover:text-slate-900 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Unduh Template Excel
                </button>
              </div>
            </div>
          )}

          {/* Connected Workspace Content */}
          {source && (
            <>
              {/* Connected Source Control Bar */}
              <div className="bg-white border border-slate-200 rounded-xl px-5 py-3.5 space-y-3 no-print">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 min-w-0">
                    <span className="font-semibold text-slate-900 truncate max-w-[260px]">
                      {source.fileName}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {source.type === 'gdrive' ? 'Google Drive' : 'File Lokal'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {source.rowCount.toLocaleString('id-ID')} baris
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      Sinkron terakhir {source.lastSyncedAt}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {source.availableSheets.length > 1 && (
                      <select
                        value={source.sheetName}
                        onChange={(e) => handleSwitchSheet(e.target.value)}
                        aria-label="Pilih tab sheet presensi"
                        className="h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
                      >
                        {source.availableSheets.map((tab) => (
                          <option key={tab} value={tab}>
                            Presensi: {tab}
                          </option>
                        ))}
                      </select>
                    )}

                    {source.type === 'gdrive' && (
                      <>
                        <select
                          value={autoSyncSeconds}
                          onChange={(e) =>
                            setAutoSyncSeconds(Number(e.target.value))
                          }
                          aria-label="Interval sinkronisasi otomatis"
                          className="h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
                        >
                          <option value={0}>Sinkron: Manual</option>
                          <option value={60}>Auto-Sync: 1 Menit</option>
                          <option value={300}>Auto-Sync: 5 Menit</option>
                        </select>

                        <button
                          type="button"
                          onClick={handleManualSync}
                          disabled={isLoadingData}
                          className="h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 ${
                              isLoadingData ? 'animate-spin' : ''
                            }`}
                          />
                          <span>Segarkan</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Category Reference Sheet Strip */}
                <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="text-slate-600 flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-800">
                      Referensi Kategori (DIVISI):
                    </span>
                    {directorySource?.kind === 'sheet1-divisi' ? (
                      <span className="text-emerald-700 font-medium tabular-nums">
                        Kolom DIVISI pada "{directorySource.sheetName}" ({directorySource.matchedRecordCount}/{records.length} terisi · {Math.max(0, records.length - directorySource.matchedRecordCount)} Lainnya)
                      </span>
                    ) : directorySource ? (
                      <span className="text-emerald-700 font-medium tabular-nums">
                        {directorySource.fileName} · Sheet "{directorySource.sheetName}" ({directorySource.matchedRecordCount}/{records.length} baris cocok)
                      </span>
                    ) : (
                      <span className="text-slate-500">
                        Menggunakan pembacaan otomatis dari kolom Shift
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {(source.availableSheets.length > 1 || source.hasDivisiColumn) && (
                      <select
                        value={
                          directorySource?.kind === 'sheet1-divisi'
                            ? '__sheet1_divisi__'
                            : directorySource &&
                              directorySource.fileName === source.fileName
                            ? directorySource.sheetName
                            : '__shift_fallback__'
                        }
                        onChange={(e) =>
                          handleSwitchDirectorySheet(e.target.value)
                        }
                        aria-label="Pilih referensi kategori"
                        className="h-7 px-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-sky-600"
                      >
                        {source.hasDivisiColumn && (
                          <option value="__sheet1_divisi__">
                            Kolom DIVISI ({source.sheetName})
                          </option>
                        )}
                        <option value="__shift_fallback__">
                          Kategori: Otomatis Shift
                        </option>
                        {source.availableSheets
                          .filter((tab) => tab !== source.sheetName)
                          .map((tab) => (
                            <option key={`dir-${tab}`} value={tab}>
                              Sheet Kategori: {tab}
                            </option>
                          ))}
                      </select>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setDriveModalMode('directory');
                        setIsDriveModalOpen(true);
                      }}
                      className="h-7 px-2.5 text-xs font-semibold text-sky-700 bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {directorySource
                        ? 'Ganti File Kategori (Excel / Drive)'
                        : 'Muat Sheet Kategori (Excel / Drive)'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Global Filter Bar: Dynamic Categories (Kode Divisi) + Filter Bulanan */}
              <GlobalFilterBar
                allRecords={records}
                filters={filters}
                hasDirectorySource={Boolean(directorySource)}
                onFiltersChange={setFilters}
                onResetFilters={() => setFilters(DEFAULT_FILTERS)}
              />

              {/* Interactive Active Filter Summary Strip */}
              {(filters.category !== 'all' ||
                filters.month !== 'all' ||
                filters.shift !== 'all' ||
                filters.discipline !== 'all' ||
                filters.selectedEmployeeId !== null ||
                filters.search.trim() !== '') && (
                <div className="px-4 py-2.5 rounded-lg bg-sky-50 border border-sky-200 flex flex-wrap items-center justify-between gap-3 text-xs text-sky-900 no-print animate-panel-enter">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">Filter Aktif:</span>
                    {filters.category !== 'all' && (
                      <button
                        type="button"
                        onClick={() =>
                          setFilters((p) => ({ ...p, category: 'all' }))
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white border border-sky-200 hover:bg-sky-100 cursor-pointer"
                      >
                        <span>Kategori: {filters.category}</span>
                        <X className="w-3 h-3" />
                      </button>
                    )}
                    {filters.month !== 'all' && (
                      <button
                        type="button"
                        onClick={() =>
                          setFilters((p) => ({ ...p, month: 'all' }))
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white border border-sky-200 hover:bg-sky-100 cursor-pointer"
                      >
                        <span>Bulan: {filters.month}</span>
                        <X className="w-3 h-3" />
                      </button>
                    )}
                    {filters.shift !== 'all' && (
                      <button
                        type="button"
                        onClick={() =>
                          setFilters((p) => ({ ...p, shift: 'all' }))
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white border border-sky-200 hover:bg-sky-100 cursor-pointer"
                      >
                        <span>Shift: {filters.shift}</span>
                        <X className="w-3 h-3" />
                      </button>
                    )}
                    {filters.discipline !== 'all' && (
                      <button
                        type="button"
                        onClick={() =>
                          setFilters((p) => ({ ...p, discipline: 'all' }))
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white border border-sky-200 hover:bg-sky-100 cursor-pointer"
                      >
                        <span>
                          Status:{' '}
                          {filters.discipline === 'perfect'
                            ? 'Tepat Waktu'
                            : 'Ada Deviasi'}
                        </span>
                        <X className="w-3 h-3" />
                      </button>
                    )}
                    {filters.selectedEmployeeId && (
                      <button
                        type="button"
                        onClick={() =>
                          setFilters((p) => ({
                            ...p,
                            selectedEmployeeId: null,
                          }))
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white border border-sky-200 hover:bg-sky-100 cursor-pointer"
                      >
                        <span>ID: {filters.selectedEmployeeId}</span>
                        <X className="w-3 h-3" />
                      </button>
                    )}
                    {filters.search.trim() !== '' && (
                      <button
                        type="button"
                        onClick={() =>
                          setFilters((p) => ({ ...p, search: '' }))
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white border border-sky-200 hover:bg-sky-100 cursor-pointer"
                      >
                        <span>Cari: "{filters.search}"</span>
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setFilters(DEFAULT_FILTERS)}
                    className="font-semibold text-sky-700 hover:underline cursor-pointer"
                  >
                    Bersihkan Semua
                  </button>
                </div>
              )}

              {/* Section Rendering */}
              {(activeSection === 'overview' || activeSection === 'charts') && (
                <AttendanceInfographics
                  allRecords={records}
                  categoryBaseRecords={categoryBaseRecords}
                  records={filteredRecords}
                  selectedCategory={filters.category}
                  onSelectCategory={(cat) =>
                    setFilters((prev) => ({
                      ...prev,
                      category: cat,
                      shift: 'all',
                    }))
                  }
                  selectedEmployeeId={filters.selectedEmployeeId}
                  onSelectEmployee={(empId) => {
                    setFilters((prev) => ({
                      ...prev,
                      selectedEmployeeId:
                        prev.selectedEmployeeId === empId ? null : empId,
                    }));
                  }}
                  onInspectEmployee={(empId) => setInspectedEmployeeId(empId)}
                />
              )}

              {(activeSection === 'overview' || activeSection === 'charts') && (
                <InteractiveCharts
                  allRecords={records}
                  filteredRecords={filteredRecords}
                  filters={filters}
                  onToggleMonth={(month) =>
                    setFilters((prev) => ({
                      ...prev,
                      month: prev.month === month ? 'all' : month,
                    }))
                  }
                  onToggleCategory={(category) =>
                    setFilters((prev) => ({
                      ...prev,
                      category: prev.category === category ? 'all' : category,
                      shift: 'all',
                    }))
                  }
                  onToggleShift={(shift) =>
                    setFilters((prev) => ({
                      ...prev,
                      shift: prev.shift === shift ? 'all' : shift,
                    }))
                  }
                  onSelectDiscipline={(discipline) =>
                    setFilters((prev) => ({ ...prev, discipline }))
                  }
                />
              )}

              {(activeSection === 'overview' || activeSection === 'ranking') && (
                <EmployeeRanking
                  records={filteredRecords}
                  filters={filters}
                  onInspectEmployee={(empId) => setInspectedEmployeeId(empId)}
                  onSelectEmployee={(empId) =>
                    setFilters((prev) => ({
                      ...prev,
                      selectedEmployeeId:
                        prev.selectedEmployeeId === empId ? null : empId,
                    }))
                  }
                />
              )}

              {(activeSection === 'overview' || activeSection === 'table') && (
                <AttendanceTable
                  allRecords={records}
                  filteredRecords={filteredRecords}
                  filters={filters}
                  onFiltersChange={setFilters}
                  onResetFilters={() => setFilters(DEFAULT_FILTERS)}
                  onInspectEmployee={(empId) => setInspectedEmployeeId(empId)}
                  searchInputRef={searchInputRef}
                />
              )}

              {(activeSection === 'overview' || activeSection === 'export') && (
                <div className="no-print">
                  <AutoExportPanel
                    recordCount={filteredRecords.length}
                    config={autoExportConfig}
                    onConfigChange={setAutoExportConfig}
                    onExportNow={(fmt) =>
                      executeLocalExport(filteredRecords, fmt, false)
                    }
                    onRequestDriveUpload={(fmt) => setPendingUploadFormat(fmt)}
                    onPrintInfographic={() => {
                      const inIframe = window.self !== window.top;
                      try {
                        window.print();
                      } catch {
                        executeLocalExport(filteredRecords, 'pdf', false);
                        return;
                      }
                      if (inIframe) {
                        showToast(
                          'Jika dialog print browser diblokir pratinjau, gunakan tombol "Cetak / Unduh PDF (.pdf)".'
                        );
                      }
                    }}
                    isUploadingToDrive={isUploadingToDrive}
                    history={exportHistory}
                  />
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Modals & Drawers */}
      <DriveBrowserModal
        isOpen={isDriveModalOpen}
        mode={driveModalMode}
        accessToken={token}
        onClose={() => {
          setIsDriveModalOpen(false);
          setDriveModalMode('attendance');
        }}
        onSelectDriveFile={(file) =>
          driveModalMode === 'directory'
            ? loadDirectoryFromDrive(file)
            : loadDriveFile(file)
        }
        onSelectLocalFile={(file) =>
          driveModalMode === 'directory'
            ? loadDirectoryFromLocal(file)
            : loadLocalFile(file)
        }
        onAuthExpired={handleAuthExpired}
      />

      <ConfirmDriveUploadModal
        isOpen={pendingUploadFormat !== null && pendingUploadArtifact !== null}
        filename={pendingUploadArtifact?.filename ?? ''}
        rowCount={filteredRecords.length}
        isSubmitting={isUploadingToDrive}
        onCancel={() => setPendingUploadFormat(null)}
        onConfirm={handleConfirmDriveUpload}
      />

      <EmployeeDetailDrawer
        employeeId={inspectedEmployeeId}
        allRecords={records}
        onClose={() => setInspectedEmployeeId(null)}
        onNavigateEmployee={(empId) => setInspectedEmployeeId(empId)}
      />
    </div>
  );
}
