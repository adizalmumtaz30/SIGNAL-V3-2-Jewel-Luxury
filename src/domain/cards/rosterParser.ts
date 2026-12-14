import { unzipSync } from 'fflate';
import type { SchoolClass } from '../types';
import type { CustomRosterMember, RosterParseResultItem, StudentRecord } from './types';

export interface ParsedTabularSheet {
  headers: string[];
  rows: string[][];
}

function detectDelimiter(firstLine: string): string {
  const tabCount = (firstLine.match(/\t/g) ?? []).length;
  const semiCount = (firstLine.match(/;/g) ?? []).length;
  const commaCount = (firstLine.match(/,/g) ?? []).length;
  if (tabCount >= semiCount && tabCount >= commaCount && tabCount > 0) return '\t';
  if (semiCount > commaCount) return ';';
  return ',';
}

export function parseDelimitedText(raw: string): ParsedTabularSheet {
  const clean = raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!clean) return { headers: [], rows: [] };

  const firstNewline = clean.indexOf('\n');
  const firstLine = firstNewline === -1 ? clean : clean.slice(0, firstNewline);
  const delimiter = detectDelimiter(firstLine);

  const parsedRows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) parsedRows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) parsedRows.push(row);

  if (parsedRows.length === 0) return { headers: [], rows: [] };
  const [headers, ...rows] = parsedRows;
  return { headers, rows };
}

function decodeXmlEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'");
}

function colLettersToIndex(letters: string): number {
  let idx = 0;
  for (let i = 0; i < letters.length; i += 1) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, idx - 1);
}

export async function parseXlsxFile(file: File): Promise<ParsedTabularSheet> {
  const buf = new Uint8Array(await file.arrayBuffer());
  const archive = unzipSync(buf);
  const decoder = new TextDecoder('utf-8');

  const sharedStringsXml = archive['xl/sharedStrings.xml']
    ? decoder.decode(archive['xl/sharedStrings.xml'])
    : '';
  const sharedStrings: string[] = [];
  if (sharedStringsXml) {
    const siMatches = sharedStringsXml.match(/<si[\s>][\s\S]*?<\/si>/g) ?? [];
    for (const si of siMatches) {
      const textParts = Array.from(si.matchAll(/<t(?:\s+[^>]*)?>([\s\S]*?)<\/t>/g)).map((m) =>
        decodeXmlEntities(m[1] ?? '')
      );
      sharedStrings.push(textParts.join('').trim());
    }
  }

  const sheetKey =
    Object.keys(archive)
      .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))
      .sort()[0] ?? '';
  if (!sheetKey) {
    throw new Error('Lembar kerja Excel tidak ditemukan di file .xlsx.');
  }

  const sheetXml = decoder.decode(archive[sheetKey]);
  const rowMatches = sheetXml.match(/<row[\s>][\s\S]*?<\/row>/g) ?? [];
  const table: string[][] = [];

  for (const rowXml of rowMatches) {
    const rowCells: string[] = [];
    const cellMatches = rowXml.match(/<c\b[\s\S]*?(?:\/>|<\/c>)/g) ?? [];
    for (const cXml of cellMatches) {
      const refMatch = cXml.match(/\br="([A-Z]+)\d+"/);
      const colIdx = refMatch ? colLettersToIndex(refMatch[1]) : rowCells.length;
      const typeMatch = cXml.match(/\bt="([^"]+)"/);
      const cellType = typeMatch?.[1] ?? '';

      let val: string;
      if (cellType === 'inlineStr') {
        val = Array.from(cXml.matchAll(/<t(?:\s+[^>]*)?>([\s\S]*?)<\/t>/g))
          .map((m) => decodeXmlEntities(m[1] ?? ''))
          .join('');
      } else {
        const vMatch = cXml.match(/<v>([\s\S]*?)<\/v>/);
        const rawVal = vMatch ? decodeXmlEntities(vMatch[1]) : '';
        if (cellType === 's') {
          const sIdx = Number(rawVal);
          val = Number.isInteger(sIdx) && sharedStrings[sIdx] !== undefined ? sharedStrings[sIdx] : '';
        } else {
          val = rawVal;
        }
      }
      while (rowCells.length <= colIdx) rowCells.push('');
      rowCells[colIdx] = val.trim();
    }
    if (rowCells.some((c) => c.length > 0)) {
      table.push(rowCells);
    }
  }

  if (table.length === 0) return { headers: [], rows: [] };
  const [headers, ...rows] = table;
  return { headers, rows };
}

export function normalizeClassMatchKey(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/^KELAS\s+/i, '')
    .replace(/[^A-Z0-9]/g, '');
}

export function resolveClassFromInput(
  rawClassName: string,
  classes: SchoolClass[],
  fallbackClassId = ''
): { classId: string; className: string } {
  const clean = rawClassName.trim();
  if (clean) {
    const targetKey = normalizeClassMatchKey(clean);
    const matched = classes.find((c) => normalizeClassMatchKey(c.name) === targetKey);
    if (matched) return { classId: matched.id, className: matched.name };
  }
  if (fallbackClassId) {
    const fb = classes.find((c) => c.id === fallbackClassId);
    if (fb) return { classId: fb.id, className: fb.name };
  }
  return { classId: '', className: clean };
}

function normalizeHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function mapTabularSheetToStudents(
  sheet: ParsedTabularSheet,
  classes: SchoolClass[],
  options?: { fallbackClassId?: string; academicYear?: string }
): Omit<StudentRecord, 'id'>[] {
  if (sheet.headers.length === 0 || sheet.rows.length === 0) return [];
  const normHeaders = sheet.headers.map(normalizeHeader);

  const findCol = (patterns: string[]): number => {
    const exact = normHeaders.findIndex((h) => patterns.some((p) => h === p));
    if (exact !== -1) return exact;
    return normHeaders.findIndex((h) => patterns.some((p) => h.includes(p)));
  };

  let nameIdx = findCol(['namalengkap', 'namasiswa', 'nama', 'fullname', 'studentname']);
  const nisIdx = findCol(['nis']);
  const nisnIdx = findCol(['nisn']);
  const classIdx = findCol(['kelas', 'rombel', 'class']);
  const genderIdx = findCol(['jeniskelamin', 'jk', 'gender', 'lp', 'kelamin']);
  const birthPlaceIdx = findCol(['tempatlahir', 'tmplahir', 'birthplace']);
  const birthDateIdx = findCol(['tanggallahir', 'tgllahir', 'ttl', 'birthdate']);
  const guardianIdx = findCol(['wali', 'orangtua', 'ortu', 'ayah', 'ibu']);
  const phoneIdx = findCol(['hp', 'telp', 'wa', 'whatsapp', 'phone']);
  const addressIdx = findCol(['alamat', 'address']);

  // Fallback if user pasted rows without header or unfamiliar first column
  const looksLikeHeader =
    nameIdx !== -1 || nisnIdx !== -1 || classIdx !== -1 || nisIdx !== -1;
  const dataRows = looksLikeHeader ? sheet.rows : [sheet.headers, ...sheet.rows];
  if (nameIdx === -1) nameIdx = 0;

  const out: Omit<StudentRecord, 'id'>[] = [];
  for (const row of dataRows) {
    const fullName = (row[nameIdx] ?? '').trim();
    if (!fullName) continue;

    const rawNis = nisIdx >= 0 && nisIdx !== nisnIdx ? (row[nisIdx] ?? '').trim() : '';
    const rawNisn = nisnIdx >= 0 ? (row[nisnIdx] ?? '').trim() : '';
    const rawClass = classIdx >= 0 ? (row[classIdx] ?? '').trim() : '';
    const rawGender = genderIdx >= 0 ? (row[genderIdx] ?? '').trim().toUpperCase() : 'L';
    const gender: 'L' | 'P' =
      rawGender === 'P' || rawGender.startsWith('P') || rawGender.includes('WANITA')
        ? 'P'
        : 'L';

    let birthPlace = birthPlaceIdx >= 0 ? (row[birthPlaceIdx] ?? '').trim() : '';
    let birthDate = birthDateIdx >= 0 ? (row[birthDateIdx] ?? '').trim() : '';
    if (!birthPlace && birthDate.includes(',')) {
      const parts = birthDate.split(',');
      birthPlace = parts[0]?.trim() ?? '';
      birthDate = parts.slice(1).join(',').trim();
    }

    const resolvedClass = resolveClassFromInput(rawClass, classes, options?.fallbackClassId);
    out.push({
      nis: rawNis,
      nisn: rawNisn,
      fullName,
      classId: resolvedClass.classId,
      className: resolvedClass.className,
      gender,
      birthPlace,
      birthDate,
      guardianName: guardianIdx >= 0 ? (row[guardianIdx] ?? '').trim() : '',
      guardianPhone: phoneIdx >= 0 ? (row[phoneIdx] ?? '').trim() : '',
      addressShort: addressIdx >= 0 ? (row[addressIdx] ?? '').trim() : '',
      photoDataUrl: '',
      status: 'active',
      academicYear: options?.academicYear ?? '',
    });
  }
  return out;
}

export function mapAiRosterToStudents(
  items: RosterParseResultItem[],
  classes: SchoolClass[],
  fallbackClassId = '',
  academicYear = ''
): Omit<StudentRecord, 'id'>[] {
  return items
    .filter((i) => i.fullName && i.fullName.trim().length > 0)
    .map((item) => {
      const resolvedClass = resolveClassFromInput(
        item.className ?? '',
        classes,
        fallbackClassId
      );
      const g = (item.gender ?? '').toUpperCase();
      return {
        nis: (item.secondaryId ?? '').trim(),
        nisn: (item.codeOrId ?? '').trim(),
        fullName: item.fullName.trim(),
        classId: resolvedClass.classId,
        className: resolvedClass.className,
        gender: g.startsWith('P') ? 'P' : 'L',
        birthPlace: '',
        birthDate: '',
        guardianName: (item.guardianName ?? '').trim(),
        guardianPhone: '',
        addressShort: '',
        photoDataUrl: '',
        status: 'active',
        academicYear,
      };
    });
}

export function mapAiRosterToCustomMembers(
  items: RosterParseResultItem[],
  defaultRole = 'Panitia'
): CustomRosterMember[] {
  return items
    .filter((i) => i.fullName && i.fullName.trim().length > 0)
    .map((item, idx) => ({
      id: `cm_${Date.now().toString(36)}_${idx}`,
      fullName: item.fullName.trim(),
      roleOrPosition: (item.roleOrDetail || defaultRole).trim(),
      codeOrNumber: (item.codeOrId || `00${idx + 1}`).trim(),
      unitOrClass: (item.className || '').trim(),
      roomOrDetail: (item.secondaryId || '').trim(),
      gender: (item.gender ?? '').toUpperCase().startsWith('P') ? 'P' : 'L',
    }));
}

export function normalizeNameTokens(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export interface BulkPhotoMatchPreview {
  fileName: string;
  file: File;
  matchedStudentId: string | null;
  matchedStudentName: string | null;
  matchReason: 'nisn' | 'nis' | 'name' | 'unmatched';
}

export function matchPhotoFilesToStudents(
  files: File[],
  candidates: StudentRecord[]
): BulkPhotoMatchPreview[] {
  return files.map((file) => {
    const base = file.name.replace(/\.[^.]+$/, '');
    const digits = base.replace(/\D/g, '');
    const normFile = normalizeNameTokens(base);

    if (digits.length >= 6) {
      const byNisn = candidates.find(
        (s) => s.nisn && s.nisn.replace(/\D/g, '') === digits
      );
      if (byNisn) {
        return {
          fileName: file.name,
          file,
          matchedStudentId: byNisn.id,
          matchedStudentName: byNisn.fullName,
          matchReason: 'nisn',
        };
      }
    }

    if (digits.length >= 3) {
      const byNis = candidates.find(
        (s) =>
          (s.nis && s.nis.replace(/\D/g, '') === digits) ||
          (s.nisn && digits.includes(s.nisn.replace(/\D/g, '')))
      );
      if (byNis) {
        return {
          fileName: file.name,
          file,
          matchedStudentId: byNis.id,
          matchedStudentName: byNis.fullName,
          matchReason: 'nis',
        };
      }
    }

    // Name fuzzy matching
    const fileWords = normFile.split(' ').filter((w) => w.length >= 2);
    let best: { student: StudentRecord; score: number } | null = null;
    for (const s of candidates) {
      const stuNorm = normalizeNameTokens(s.fullName);
      if (!stuNorm) continue;
      if (normFile === stuNorm || normFile.includes(stuNorm) || stuNorm.includes(normFile)) {
        return {
          fileName: file.name,
          file,
          matchedStudentId: s.id,
          matchedStudentName: s.fullName,
          matchReason: 'name',
        };
      }
      const stuWords = stuNorm.split(' ').filter((w) => w.length >= 2);
      const overlap = stuWords.filter((w) => fileWords.includes(w)).length;
      if (overlap >= 2 || (stuWords.length === 1 && overlap === 1)) {
        const score = overlap / Math.max(stuWords.length, 1);
        if (!best || score > best.score) {
          best = { student: s, score };
        }
      }
    }

    if (best && best.score >= 0.5) {
      return {
        fileName: file.name,
        file,
        matchedStudentId: best.student.id,
        matchedStudentName: best.student.fullName,
        matchReason: 'name',
      };
    }

    return {
      fileName: file.name,
      file,
      matchedStudentId: null,
      matchedStudentName: null,
      matchReason: 'unmatched',
    };
  });
}

export async function compressImageFileToDataUrl(
  file: File,
  targetWidth = 450,
  targetHeight = 600
): Promise<string> {
  const { optimizeImageToWebp } = await import('../../utils/webpOptimizer');
  const res = await optimizeImageToWebp(file, {
    kind: 'portrait',
    maxWidth: targetWidth,
    maxHeight: targetHeight,
    quality: 0.85,
    aspectCrop: true,
  });
  return res.dataUrl;
}

