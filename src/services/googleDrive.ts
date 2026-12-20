import type { DriveFileItem, SheetTab } from '../types/attendance';

export const GOOGLE_SHEET_MIME = 'application/vnd.google-apps.spreadsheet';
export const CSV_MIME = 'text/csv';
export const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export const XLS_MIME = 'application/vnd.ms-excel';

export class AuthExpiredError extends Error {
  constructor(message = 'Sesi Google Drive telah berakhir. Silakan masuk kembali.') {
    super(message);
    this.name = 'AuthExpiredError';
  }
}

async function handleApiResponse<T>(res: Response): Promise<T> {
  if (res.status === 401) {
    throw new AuthExpiredError();
  }
  if (!res.ok) {
    let message = `Permintaan gagal (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error?.message) {
        message = data.error.message;
      }
    } catch {
      // ignore json parse failure
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export async function listDriveAttendanceFiles(
  accessToken: string,
  searchQuery = ''
): Promise<DriveFileItem[]> {
  const mimeFilter = [
    `mimeType = '${GOOGLE_SHEET_MIME}'`,
    `mimeType = '${CSV_MIME}'`,
    `mimeType = '${XLSX_MIME}'`,
    `mimeType = '${XLS_MIME}'`,
  ].join(' or ');

  const sanitizedSearch = searchQuery.trim().replace(/'/g, "\\'");
  const qParts = [`(${mimeFilter})`, 'trashed = false'];
  if (sanitizedSearch) {
    qParts.push(`name contains '${sanitizedSearch}'`);
  }

  const params = new URLSearchParams({
    q: qParts.join(' and '),
    fields: 'files(id,name,mimeType,modifiedTime,size,webViewLink)',
    orderBy: 'modifiedTime desc',
    pageSize: '30',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });

  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  const data = await handleApiResponse<{ files?: DriveFileItem[] }>(res);
  return data.files ?? [];
}

export async function getSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<{ title: string; sheets: SheetTab[] }> {
  const params = new URLSearchParams({
    fields: 'properties.title,sheets.properties(sheetId,title)',
  });

  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}?${params.toString()}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  const data = await handleApiResponse<{
    properties?: { title?: string };
    sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
  }>(res);

  const sheets: SheetTab[] = (data.sheets ?? [])
    .map((s) => ({
      sheetId: s.properties?.sheetId ?? 0,
      title: s.properties?.title ?? 'Sheet1',
    }))
    .filter((s) => Boolean(s.title));

  return {
    title: data.properties?.title ?? 'Spreadsheet',
    sheets,
  };
}

export async function getSpreadsheetSheetValues(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string
): Promise<unknown[][]> {
  const escapedTitle = sheetTitle.replace(/'/g, "''");
  const range = `'${escapedTitle}'`;

  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(range)}?valueRenderOption=FORMATTED_VALUE`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  const data = await handleApiResponse<{ values?: unknown[][] }>(res);
  return data.values ?? [];
}

export async function downloadDriveFileBinary(
  accessToken: string,
  fileId: string
): Promise<ArrayBuffer> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      fileId
    )}?alt=media&supportsAllDrives=true`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (res.status === 401) {
    throw new AuthExpiredError();
  }
  if (!res.ok) {
    throw new Error(`Gagal mengunduh file dari Google Drive (${res.status})`);
  }
  return res.arrayBuffer();
}

export async function uploadReportToDrive(
  accessToken: string,
  filename: string,
  blob: Blob,
  mimeType: string
): Promise<{ id: string; name: string; webViewLink?: string }> {
  const metadata = {
    name: filename,
    mimeType,
  };

  const form = new FormData();
  form.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json' })
  );
  form.append('file', blob, filename);

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: form,
    }
  );

  return handleApiResponse<{ id: string; name: string; webViewLink?: string }>(res);
}
