import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { AttendanceRecord } from '../types/attendance';
import {
  computeEmployeeRankings,
  getOrderedCategories,
} from './attendanceParser';

interface JsPdfWithAutoTable extends jsPDF {
  lastAutoTable?: {
    finalY?: number;
  };
}

export interface PdfExportOptions {
  baseFileName?: string;
  filterSummary?: string;
}

export function generateAttendancePdfBlob(
  records: AttendanceRecord[],
  options: PdfExportOptions = {}
): { blob: Blob; filename: string; mimeType: string } {
  const dateStamp = new Date().toISOString().slice(0, 10);
  const baseName = options.baseFileName || 'Laporan_Presensi';
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  }) as JsPdfWithAutoTable;

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;

  // Compute summary totals
  let totalOnTime = 0;
  let totalLateIn = 0;
  let totalEarlyOut = 0;
  let totalMissingLate = 0;
  let totalMissingEarly = 0;
  const empSet = new Set<string>();

  records.forEach((r) => {
    totalOnTime += r.onTime;
    totalLateIn += r.lateIn;
    totalEarlyOut += r.earlyOut;
    totalMissingLate += r.missingHoursLateIn;
    totalMissingEarly += r.missingHoursEarlyOut;
    empSet.add(r.employeeId || r.employeeName);
  });

  const totalEvents = totalOnTime + totalLateIn + totalEarlyOut;
  const onTimeRate = totalEvents > 0 ? (totalOnTime / totalEvents) * 100 : 0;
  const totalMissingHours = totalMissingLate + totalMissingEarly;

  // Header Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 24, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('Laporan Dashboard Presensi Karyawan', marginX, 11);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  const printedAt = new Date().toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  const subParts = [
    `Sumber: ${baseName}`,
    options.filterSummary ? `Filter: ${options.filterSummary}` : null,
    `Total: ${records.length.toLocaleString('id-ID')} baris (${empSet.size} karyawan)`,
    `Dicetak: ${printedAt}`,
  ].filter(Boolean);
  doc.text(subParts.join('  |  '), marginX, 18);

  // KPI Summary Strip (4 clean boxes)
  const kpiY = 30;
  const kpiGap = 4;
  const kpiW = (contentWidth - kpiGap * 3) / 4;
  const kpiH = 18;
  const kpis = [
    {
      label: 'Tingkat Tepat Waktu',
      value: `${onTimeRate.toFixed(1)}%`,
      sub: `${totalOnTime.toLocaleString('id-ID')} / ${totalEvents.toLocaleString('id-ID')} presensi`,
      accent: [2, 132, 199] as const,
    },
    {
      label: 'Total On Time',
      value: `${totalOnTime.toLocaleString('id-ID')} hari`,
      sub: `${empSet.size} karyawan unik`,
      accent: [5, 150, 105] as const,
    },
    {
      label: 'Late in / Early out',
      value: `${totalLateIn.toLocaleString('id-ID')} / ${totalEarlyOut.toLocaleString('id-ID')}`,
      sub: `Total ${(totalLateIn + totalEarlyOut).toLocaleString('id-ID')} deviasi`,
      accent: [217, 119, 6] as const,
    },
    {
      label: 'Total Jam Hilang',
      value: `${totalMissingHours.toLocaleString('id-ID')} jam`,
      sub: `Late ${totalMissingLate}j · Early ${totalMissingEarly}j`,
      accent: [225, 29, 72] as const,
    },
  ];

  kpis.forEach((kpi, idx) => {
    const x = marginX + idx * (kpiW + kpiGap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, kpiY, kpiW, kpiH, 2, 2, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.label, x + 3.5, kpiY + 5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(kpi.accent[0], kpi.accent[1], kpi.accent[2]);
    doc.text(kpi.value, x + 3.5, kpiY + 11.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.sub, x + 3.5, kpiY + 15.5);
  });

  let nextY = kpiY + kpiH + 7;

  // Section 1: Ringkasan Per Kategori (DIVISI)
  const orderedCats = getOrderedCategories(records);
  if (orderedCats.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text('1. Ringkasan Per Kategori (DIVISI)', marginX, nextY);

    const catRows = orderedCats.map((cat, idx) => {
      const catRecords = records.filter((r) => r.category === cat);
      const emps = new Set<string>();
      let onTime = 0;
      let lateIn = 0;
      let earlyOut = 0;
      let missing = 0;
      catRecords.forEach((r) => {
        emps.add(r.employeeId || r.employeeName);
        onTime += r.onTime;
        lateIn += r.lateIn;
        earlyOut += r.earlyOut;
        missing += r.missingHoursLateIn + r.missingHoursEarlyOut;
      });
      const tot = onTime + lateIn + earlyOut;
      const rate = tot > 0 ? (onTime / tot) * 100 : 0;
      return [
        String(idx + 1),
        cat,
        String(emps.size),
        String(catRecords.length),
        onTime.toLocaleString('id-ID'),
        lateIn.toLocaleString('id-ID'),
        earlyOut.toLocaleString('id-ID'),
        `${missing.toLocaleString('id-ID')} j`,
        `${rate.toFixed(1)}%`,
      ];
    });

    autoTable(doc, {
      startY: nextY + 2.5,
      margin: { left: marginX, right: marginX },
      head: [
        [
          'No',
          'Kategori (DIVISI)',
          'Karyawan',
          'Baris',
          'On Time',
          'Late in',
          'Early out',
          'Jam Hilang',
          'On-Time Rate',
        ],
      ],
      body: catRows,
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 2, textColor: [30, 41, 59] },
      headStyles: {
        fillColor: [241, 245, 249],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 10 },
        2: { halign: 'right' },
        3: { halign: 'right' },
        4: { halign: 'right' },
        5: { halign: 'right' },
        6: { halign: 'right' },
        7: { halign: 'right' },
        8: { halign: 'right', fontStyle: 'bold' },
      },
    });

    nextY = (doc.lastAutoTable?.finalY ?? nextY + 25) + 7;
  }

  // Section 2: Rangking Karyawan
  const rankings = computeEmployeeRankings(records, 'discipline');
  if (rankings.length > 0) {
    if (nextY > doc.internal.pageSize.getHeight() - 35) {
      doc.addPage();
      nextY = 16;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `2. Rangking Kedisiplinan Karyawan (${rankings.length} karyawan)`,
      marginX,
      nextY
    );

    autoTable(doc, {
      startY: nextY + 2.5,
      margin: { left: marginX, right: marginX },
      head: [
        [
          'Rank',
          'Employee Name',
          'ID / NIP',
          'Kategori (DIVISI)',
          'Shift',
          'On Time',
          'Late',
          'Early',
          'Jam Hilang',
          'Rate %',
        ],
      ],
      body: rankings.map((r) => [
        `#${r.rank}`,
        r.employeeName,
        r.employeeId,
        r.category,
        r.shift,
        r.onTime.toLocaleString('id-ID'),
        r.lateIn.toLocaleString('id-ID'),
        r.earlyOut.toLocaleString('id-ID'),
        `${r.totalMissingHours.toLocaleString('id-ID')} j`,
        `${r.onTimeRate.toFixed(1)}%`,
      ]),
      theme: 'striped',
      styles: { fontSize: 7.5, cellPadding: 1.8, textColor: [30, 41, 59] },
      headStyles: {
        fillColor: [2, 132, 199],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 12, fontStyle: 'bold' },
        5: { halign: 'right' },
        6: { halign: 'right' },
        7: { halign: 'right' },
        8: { halign: 'right' },
        9: { halign: 'right', fontStyle: 'bold' },
      },
    });

    nextY = (doc.lastAutoTable?.finalY ?? nextY + 30) + 7;
  }

  // Section 3: Data Lengkap Presensi
  if (records.length > 0) {
    if (nextY > doc.internal.pageSize.getHeight() - 35) {
      doc.addPage();
      nextY = 16;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `3. Data Presensi Detail (${records.length.toLocaleString('id-ID')} baris)`,
      marginX,
      nextY
    );

    autoTable(doc, {
      startY: nextY + 2.5,
      margin: { left: marginX, right: marginX },
      head: [
        [
          'No',
          'Employee Name',
          'Employee ID',
          'Attendance Month',
          'Kategori (DIVISI)',
          'Shift',
          'On Time',
          'Late in',
          'Early out',
          'Miss Late',
          'Miss Early',
        ],
      ],
      body: records.map((r, i) => [
        String(i + 1),
        r.employeeName,
        r.employeeId,
        r.attendanceMonth,
        r.category,
        r.shift,
        String(r.onTime),
        String(r.lateIn),
        String(r.earlyOut),
        String(r.missingHoursLateIn),
        String(r.missingHoursEarlyOut),
      ]),
      foot: [
        [
          '',
          `Total (${records.length.toLocaleString('id-ID')} baris)`,
          '',
          '',
          '',
          '',
          totalOnTime.toLocaleString('id-ID'),
          totalLateIn.toLocaleString('id-ID'),
          totalEarlyOut.toLocaleString('id-ID'),
          totalMissingLate.toLocaleString('id-ID'),
          totalMissingEarly.toLocaleString('id-ID'),
        ],
      ],
      showFoot: 'lastPage',
      theme: 'grid',
      styles: { fontSize: 7.2, cellPadding: 1.6, textColor: [30, 41, 59] },
      headStyles: {
        fillColor: [15, 23, 42],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      footStyles: {
        fillColor: [241, 245, 249],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 9 },
        6: { halign: 'right' },
        7: { halign: 'right' },
        8: { halign: 'right' },
        9: { halign: 'right' },
        10: { halign: 'right' },
      },
    });
  }

  // Page numbers on every page
  const totalPages = doc.getNumberOfPages();
  const pageHeight = doc.internal.pageSize.getHeight();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      'Presensi Analytics · Laporan Otomatis',
      marginX,
      pageHeight - 6
    );
    doc.text(
      `Halaman ${p} dari ${totalPages}`,
      pageWidth - marginX,
      pageHeight - 6,
      { align: 'right' }
    );
  }

  const blob = doc.output('blob');
  return {
    blob,
    filename: `${baseName}_Laporan_${dateStamp}.pdf`,
    mimeType: 'application/pdf',
  };
}
