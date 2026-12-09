import { strToU8, zipSync } from 'fflate';
import type { AppState, Day, ScheduleEntry } from '../domain/types';
import { getTimelineRows, isSlotBlocked, jpToAstronomical } from '../domain/time';

function compactSubjectLabel(name: string, code?: string): string {
  const clean = name.trim();
  if (clean.length <= 18) return clean;
  if (code && code.trim()) return `${code.trim()} — ${clean.slice(0, 14)}…`;
  return `${clean.slice(0, 16)}…`;
}

function compactTeacherLabel(name: string, code?: string): string {
  if (code && code.trim()) return code.trim();
  const base = name.split(',')[0]?.trim() || name.trim();
  return base.length <= 16 ? base : `${base.slice(0, 14)}…`;
}

function escapeXml(value: string | number | boolean | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colLetter(colIndexZeroBased: number): string {
  let n = colIndexZeroBased + 1;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

type CellStyleIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

interface XlsxCell {
  value?: string | number;
  formula?: string;
  style?: CellStyleIndex;
}

interface XlsxSheetSpec {
  name: string;
  rows: XlsxCell[][];
  colWidths: number[];
  merges?: Array<{ sRow: number; sCol: number; eRow: number; eCol: number }>;
  freezeRow?: number;
}

function sanitizeSheetName(name: string): string {
  return name.replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 31) || 'Sheet';
}

function buildSheetXml(sheet: XlsxSheetSpec): string {
  const colDefs = sheet.colWidths
    .map((width, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${width}" customWidth="1"/>`)
    .join('');

  const rowsXml = sheet.rows
    .map((row, rowIdx) => {
      const rNum = rowIdx + 1;
      const cellsXml = row
        .map((cell, colIdx) => {
          const ref = `${colLetter(colIdx)}${rNum}`;
          const styleAttr = cell.style ? ` s="${cell.style}"` : '';
          if (cell.formula) {
            return `<c r="${ref}"${styleAttr}><f>${escapeXml(cell.formula)}</f></c>`;
          }
          if (typeof cell.value === 'number' && Number.isFinite(cell.value)) {
            return `<c r="${ref}"${styleAttr}><v>${cell.value}</v></c>`;
          }
          const str = String(cell.value ?? '');
          return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t xml:space="preserve">${escapeXml(str)}</t></is></c>`;
        })
        .join('');
      return `<row r="${rNum}">${cellsXml}</row>`;
    })
    .join('');

  const mergesXml =
    sheet.merges && sheet.merges.length > 0
      ? `<mergeCells count="${sheet.merges.length}">${sheet.merges
          .map((m) => `<mergeCell ref="${colLetter(m.sCol)}${m.sRow + 1}:${colLetter(m.eCol)}${m.eRow + 1}"/>`)
          .join('')}</mergeCells>`
      : '';

  const sheetViews =
    sheet.freezeRow && sheet.freezeRow > 0
      ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${sheet.freezeRow}" topLeftCell="A${sheet.freezeRow + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
      : `<sheetViews><sheetView workbookViewId="0"/></sheetViews>`;

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/relationships">
  <sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
  ${sheetViews}
  <sheetFormatPr defaultRowHeight="20"/>
  <cols>${colDefs}</cols>
  <sheetData>${rowsXml}</sheetData>
  ${mergesXml}
  <pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>
</worksheet>`;
}

function buildStylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="1">
    <numFmt numFmtId="164" formatCode="0.0"/>
  </numFmts>
  <fonts count="7">
    <font><sz val="10"/><color rgb="FF1E293B"/><name val="Arial"/></font>
    <font><b/><sz val="13"/><color rgb="FF16483F"/><name val="Arial"/></font>
    <font><i/><sz val="9"/><color rgb="FF475569"/><name val="Arial"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Arial"/></font>
    <font><b/><sz val="10"/><color rgb="FF16483F"/><name val="Arial"/></font>
    <font><sz val="9"/><color rgb="FF8A5A12"/><name val="Arial"/></font>
    <font><b/><sz val="10"/><color rgb="FF9F1239"/><name val="Arial"/></font>
  </fonts>
  <fills count="7">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF16483F"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE6F0EC"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEF8E7"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF2EFE9"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFF1F2"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFD1DCD7"/></left>
      <right style="thin"><color rgb="FFD1DCD7"/></right>
      <top style="thin"><color rgb="FFD1DCD7"/></top>
      <bottom style="thin"><color rgb="FFD1DCD7"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="11">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="4" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="5" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="4" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="6" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
  </cellXfs>
</styleSheet>`;
}

function buildXlsxArchive(sheets: XlsxSheetSpec[]): Uint8Array {
  const files: Record<string, Uint8Array> = {};

  const sheetOverrideTags = sheets
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    )
    .join('');

  files['[Content_Types].xml'] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.workbook+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${sheetOverrideTags}
</Types>`);

  files['_rels/.rels'] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`);

  const sheetTags = sheets
    .map(
      (s, i) =>
        `<sheet name="${escapeXml(sanitizeSheetName(s.name))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`,
    )
    .join('');

  files['xl/workbook.xml'] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/relationships">
  <sheets>${sheetTags}</sheets>
</workbook>`);

  const sheetRels = sheets
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
    )
    .join('');

  files['xl/_rels/workbook.xml.rels'] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${sheetRels}
  <Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`);

  files['xl/styles.xml'] = strToU8(buildStylesXml());

  sheets.forEach((sheet, idx) => {
    files[`xl/worksheets/sheet${idx + 1}.xml`] = strToU8(buildSheetXml(sheet));
  });

  return zipSync(files, { level: 6 });
}

export function buildScheduleXlsxBytes(state: AppState, entriesOverride?: ScheduleEntry[]): Uint8Array {
  const entries = entriesOverride ?? state.draft ?? state.activeSchedule ?? [];
  const activeDays: Day[] = state.settings.activeDays;
  const activeClasses = state.classes.filter((c) => c.isActive);
  const activeTeachers = state.teachers.filter((t) => t.isActive);
  const subjectById = new Map(state.subjects.map((s) => [s.id, s]));
  const teacherById = new Map(state.teachers.map((t) => [t.id, t]));
  const classById = new Map(state.classes.map((c) => [c.id, c]));
  const timelineRows = getTimelineRows(state.slots, state.settings.teachingPeriodsPerDay);

  const slotByDayOrder = new Map(state.slots.map((s) => [`${s.day}|${s.order}`, s]));
  const teachingSlotByDayJp = new Map(
    state.slots.filter((s) => s.kind === 'TEACHING' && s.jpNo != null).map((s) => [`${s.day}|${s.jpNo}`, s]),
  );
  const classEntryByKey = new Map(entries.map((e) => [`${e.classId}|${e.day}|${e.jpNo}`, e]));

  const teacherEntriesByDayJp = new Map<string, ScheduleEntry[]>();
  const teacherCount = new Map<string, number>();
  for (const e of entries) {
    const tk = `${e.teacherId}|${e.day}|${e.jpNo}`;
    const list = teacherEntriesByDayJp.get(tk) ?? [];
    list.push(e);
    teacherEntriesByDayJp.set(tk, list);
    teacherCount.set(e.teacherId, (teacherCount.get(e.teacherId) ?? 0) + 1);
  }

  const periodMinutes = state.settings.periodMinutes ?? 40;
  const statusLabel = state.draft ? 'PRATINJAU DRAFT' : state.activeSchedule ? 'JADWAL TERBIT RESMI' : 'KOSONG';

  // --- SHEET 1: Jadwal Per Kelas ---
  const classRows: XlsxCell[][] = [];
  const classMerges: NonNullable<XlsxSheetSpec['merges']> = [];
  const totalClassCols = 2 + activeDays.length;

  classRows.push([{ value: `${state.settings.schoolName} — Matriks Jadwal Per Kelas`, style: 1 }]);
  classMerges.push({ sRow: 0, sCol: 0, eRow: 0, eCol: totalClassCols - 1 });
  classRows.push([
    {
      value: `Tahun Ajaran ${state.settings.academicYear} · Semester ${state.settings.semester} · Status: ${statusLabel} · Durasi ${periodMinutes} menit/JP`,
      style: 2,
    },
  ]);
  classMerges.push({ sRow: 1, sCol: 0, eRow: 1, eCol: totalClassCols - 1 });
  classRows.push([]);

  for (const cls of activeClasses) {
    const clsTotal = entries.filter((e) => e.classId === cls.id).length;
    const bannerRowIdx = classRows.length;
    classRows.push([
      { value: `KELAS ${cls.name} (Tingkat ${cls.level}) — ${clsTotal} JP/Minggu`, style: 4 },
      ...Array.from({ length: totalClassCols - 1 }, () => ({ value: '', style: 4 as CellStyleIndex })),
    ]);
    classMerges.push({ sRow: bannerRowIdx, sCol: 0, eRow: bannerRowIdx, eCol: totalClassCols - 1 });

    classRows.push([
      { value: 'Jam / JP', style: 3 },
      { value: 'Waktu', style: 3 },
      ...activeDays.map((d) => ({ value: d, style: 3 as CellStyleIndex })),
    ]);

    for (const tRow of timelineRows) {
      const timeRange = `${tRow.start}–${tRow.end}`;
      if (!tRow.isKbm) {
        classRows.push([
          { value: tRow.defaultLabel, style: 7 },
          { value: timeRange, style: 7 },
          ...activeDays.map((day) => {
            const slot = slotByDayOrder.get(`${day}|${tRow.order}`);
            return { value: slot?.activityName || slot?.label || tRow.defaultLabel, style: 7 as CellStyleIndex };
          }),
        ]);
        continue;
      }

      const jpNo = tRow.jpNo!;
      const rowCells: XlsxCell[] = [
        { value: `JP ${String(jpNo).padStart(2, '0')}`, style: 6 },
        { value: timeRange, style: 6 },
      ];
      for (const day of activeDays) {
        const slot = teachingSlotByDayJp.get(`${day}|${jpNo}`);
        if (isSlotBlocked(slot)) {
          rowCells.push({ value: slot?.activityName || slot?.label || 'Non-KBM', style: 7 });
          continue;
        }
        const e = classEntryByKey.get(`${cls.id}|${day}|${jpNo}`);
        if (!e) {
          rowCells.push({ value: '—', style: 6 });
          continue;
        }
        const sub = subjectById.get(e.subjectId);
        const tch = teacherById.get(e.teacherId);
        const subLabel = compactSubjectLabel(sub?.name ?? e.subjectId, sub?.code);
        const tchLabel = tch?.code || compactTeacherLabel(tch?.name ?? '', tch?.code);
        const roomLabel = sub?.specialRoom ? ` [${sub.specialRoom}]` : '';
        rowCells.push({ value: `${subLabel} (${tchLabel})${roomLabel}`, style: 5 });
      }
      classRows.push(rowCells);
    }
    classRows.push([]);
  }

  // --- SHEET 2: Jadwal Per Guru ---
  const teacherRows: XlsxCell[][] = [];
  const teacherMerges: NonNullable<XlsxSheetSpec['merges']> = [];

  teacherRows.push([{ value: `${state.settings.schoolName} — Matriks Jadwal Per Guru`, style: 1 }]);
  teacherMerges.push({ sRow: 0, sCol: 0, eRow: 0, eCol: totalClassCols - 1 });
  teacherRows.push([
    {
      value: `Tahun Ajaran ${state.settings.academicYear} · Semester ${state.settings.semester} · Status: ${statusLabel}`,
      style: 2,
    },
  ]);
  teacherMerges.push({ sRow: 1, sCol: 0, eRow: 1, eCol: totalClassCols - 1 });
  teacherRows.push([]);

  for (const teacher of activeTeachers) {
    const jpTotal = teacherCount.get(teacher.id) ?? 0;
    const astro = jpToAstronomical(jpTotal, periodMinutes);
    const maxJP = teacher.maxWeeklyJP > 0 ? teacher.maxWeeklyJP : (state.settings.maxWeeklyJP ?? 24);
    const bannerRowIdx = teacherRows.length;
    teacherRows.push([
      {
        value: `${teacher.code} · ${teacher.name} — ${jpTotal}/${maxJP} JP (${astro.hours} Jam Efektif)`,
        style: 4,
      },
      ...Array.from({ length: totalClassCols - 1 }, () => ({ value: '', style: 4 as CellStyleIndex })),
    ]);
    teacherMerges.push({ sRow: bannerRowIdx, sCol: 0, eRow: bannerRowIdx, eCol: totalClassCols - 1 });

    teacherRows.push([
      { value: 'Jam / JP', style: 3 },
      { value: 'Waktu', style: 3 },
      ...activeDays.map((d) => ({ value: d, style: 3 as CellStyleIndex })),
    ]);

    for (const tRow of timelineRows) {
      const timeRange = `${tRow.start}–${tRow.end}`;
      if (!tRow.isKbm) {
        teacherRows.push([
          { value: tRow.defaultLabel, style: 7 },
          { value: timeRange, style: 7 },
          ...activeDays.map((day) => {
            const slot = slotByDayOrder.get(`${day}|${tRow.order}`);
            return { value: slot?.activityName || slot?.label || tRow.defaultLabel, style: 7 as CellStyleIndex };
          }),
        ]);
        continue;
      }

      const jpNo = tRow.jpNo!;
      const rowCells: XlsxCell[] = [
        { value: `JP ${String(jpNo).padStart(2, '0')}`, style: 6 },
        { value: timeRange, style: 6 },
      ];
      for (const day of activeDays) {
        const slot = teachingSlotByDayJp.get(`${day}|${jpNo}`);
        if (isSlotBlocked(slot)) {
          rowCells.push({ value: slot?.activityName || slot?.label || 'Non-KBM', style: 7 });
          continue;
        }
        const matched = teacherEntriesByDayJp.get(`${teacher.id}|${day}|${jpNo}`) ?? [];
        if (matched.length === 0) {
          const isUnavailDay = teacher.availableDays && teacher.availableDays.length > 0 && !teacher.availableDays.includes(day);
          const isUnavailSlot = teacher.unavailableSlots?.some((u) => u.day === day && u.jpNo === jpNo);
          rowCells.push({ value: isUnavailDay || isUnavailSlot ? 'Tidak Tersedia' : '—', style: isUnavailDay || isUnavailSlot ? 7 : 6 });
          continue;
        }
        const label = matched
          .map((e) => {
            const clsName = classById.get(e.classId)?.name ?? e.classId;
            const sub = subjectById.get(e.subjectId);
            const room = sub?.specialRoom ? ` [${sub.specialRoom}]` : '';
            return `${clsName} · ${compactSubjectLabel(sub?.name ?? e.subjectId, sub?.code)}${room}`;
          })
          .join(' / ');
        rowCells.push({ value: label, style: matched.length > 1 ? 9 : 5 });
      }
      teacherRows.push(rowCells);
    }
    teacherRows.push([]);
  }

  // --- SHEET 3: Rekap Beban JTM ---
  const recapRows: XlsxCell[][] = [];
  const recapMerges: NonNullable<XlsxSheetSpec['merges']> = [];
  recapRows.push([{ value: `${state.settings.schoolName} — Rekapitulasi Beban JTM Guru`, style: 1 }]);
  recapMerges.push({ sRow: 0, sCol: 0, eRow: 0, eCol: 7 });
  recapRows.push([
    {
      value: `Tahun Ajaran ${state.settings.academicYear} · Semester ${state.settings.semester} · ${periodMinutes} Menit/JP`,
      style: 2,
    },
  ]);
  recapMerges.push({ sRow: 1, sCol: 0, eRow: 1, eCol: 7 });
  recapRows.push([]);
  recapRows.push([
    { value: 'No', style: 3 },
    { value: 'Kode', style: 3 },
    { value: 'Nama Guru', style: 3 },
    { value: 'Mata Pelajaran Diampu', style: 3 },
    { value: 'Beban JP/Minggu', style: 3 },
    { value: 'Jam Efektif', style: 3 },
    { value: 'Kuota Maks (JP)', style: 3 },
    { value: 'Status Beban', style: 3 },
  ]);

  const dataStartRow = 5; // 1-indexed row 5
  activeTeachers.forEach((teacher, idx) => {
    const r = dataStartRow + idx;
    const jpTotal = teacherCount.get(teacher.id) ?? 0;
    const maxJP = teacher.maxWeeklyJP > 0 ? teacher.maxWeeklyJP : (state.settings.maxWeeklyJP ?? 24);
    const subjectNames = teacher.subjectIds
      .map((id) => subjectById.get(id)?.name ?? id)
      .join(', ');
    const overloaded = jpTotal > maxJP;
    recapRows.push([
      { value: idx + 1, style: 6 },
      { value: teacher.code, style: 6 },
      { value: teacher.name, style: 5 },
      { value: subjectNames || '—', style: 5 },
      { value: jpTotal, style: overloaded ? 9 : 6 },
      { formula: `ROUND(E${r}*${periodMinutes}/60,1)`, style: 10 },
      { value: maxJP, style: 6 },
      { formula: `IF(E${r}>G${r},"Melebihi Kuota",IF(E${r}=0,"Belum Ada Jam","Memenuhi"))`, style: overloaded ? 9 : 6 },
    ]);
  });

  if (activeTeachers.length > 0) {
    const dataEndRow = dataStartRow + activeTeachers.length - 1;
    recapRows.push([
      { value: '', style: 8 },
      { value: 'TOTAL', style: 8 },
      { value: `${activeTeachers.length} Guru Aktif`, style: 8 },
      { value: `${activeClasses.length} Rombel Aktif`, style: 8 },
      { formula: `SUM(E${dataStartRow}:E${dataEndRow})`, style: 8 },
      { formula: `SUM(F${dataStartRow}:F${dataEndRow})`, style: 8 },
      { formula: `SUM(G${dataStartRow}:G${dataEndRow})`, style: 8 },
      { value: 'Terverifikasi', style: 8 },
    ]);
  }

  return buildXlsxArchive([
    {
      name: 'Jadwal Per Kelas',
      rows: classRows,
      colWidths: [16, 14, ...activeDays.map(() => 24)],
      merges: classMerges,
    },
    {
      name: 'Jadwal Per Guru',
      rows: teacherRows,
      colWidths: [16, 14, ...activeDays.map(() => 24)],
      merges: teacherMerges,
    },
    {
      name: 'Rekap Beban JTM',
      rows: recapRows,
      colWidths: [6, 10, 28, 30, 16, 14, 16, 18],
      merges: recapMerges,
      freezeRow: 4,
    },
  ]);
}

export function exportScheduleXLSX(state: AppState, entriesOverride?: ScheduleEntry[]): void {
  const bytes = buildScheduleXlsxBytes(state, entriesOverride);
  const cleanYear = state.settings.academicYear.replace(/[^a-zA-Z0-9]/g, '-');
  const filename = `SAKALA-Jadwal-${cleanYear}.xlsx`;
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
