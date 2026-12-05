import type { Editor } from '@tiptap/core';
import mammoth from 'mammoth';
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx';
import QRCode from 'qrcode';
import type { AppState, Teacher } from '../../domain/types';
import type {
  DocumentKind,
  DocumentStudioPageSettings,
  TipTapJSONContent,
  TipTapJSONNode,
} from '../../domain/persuratan/types';
import { sanitizePastedHtml } from '../../domain/persuratan/studio/contentValidation';
import {
  computeNextSequentialNumber,
  DEFAULT_KIND_CODES,
  formatRomanMonth,
} from '../../domain/persuratan/finalization/numberingEngine';
import {
  aggregateTeacherWorkloadFromEntries,
  aggregateTeacherWorkloadFromRequirements,
  resolveWorkloadSource,
} from '../../domain/scheduleSources';
import { formatIndonesianDate } from '../../domain/persuratan/selectors';

// ============================================================================
// 1. SMART PASTE CLEANER (WhatsApp / Word / PDF HTML Normalization)
// ============================================================================

const NOISE_BLOCK_TAGS = /<(script|style|iframe|object|embed|svg|math|meta|link|title|xml)\b[^>]*>[\s\S]*?<\/\1>/gi;
const WORD_CONDITIONAL_COMMENTS = /<!--\[if[\s\S]*?<!\[endif\]-->/gi;
const OFFICE_TAGS = /<\/?(?:o|w|v|m):[a-z0-9_-]+[^>]*>/gi;
const FONT_WRAPPER_TAGS = /<\/?(?:font|span)\b[^>]*>/gi;

/**
 * Cleans pasted HTML from WhatsApp Web, Microsoft Word, Google Docs, or PDFs:
 * strips foreign fonts, inline background colors, rogue margins, Office XML tags,
 * while preserving structural semantics (p, h1-h3, b/strong, i/em, u, ul/ol/li, table).
 */
export function cleanPastedOfficialHtml(rawHtml: string): string {
  if (typeof rawHtml !== 'string' || !rawHtml.trim()) {
    return '';
  }

  let cleaned = rawHtml
    .replace(WORD_CONDITIONAL_COMMENTS, '')
    .replace(NOISE_BLOCK_TAGS, '')
    .replace(OFFICE_TAGS, '')
    .replace(/<\/?o:p\b[^>]*>/gi, '')
    .replace(/\s+(?:style|class|id|lang|dir|face|size|color|bgcolor|align|valign|data-[a-z0-9_-]+)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(FONT_WRAPPER_TAGS, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]{2,}/g, ' ');

  // Normalize <div> paragraphs from WhatsApp/Web copy into clean <p>
  cleaned = cleaned
    .replace(/<div\b[^>]*>/gi, '<p>')
    .replace(/<\/div>/gi, '</p>')
    .replace(/<p>\s*<\/p>/gi, '');

  return sanitizePastedHtml(cleaned);
}

// ============================================================================
// 2. PAGE-FIT TELEMETRY (A4 / F4 Line & Page Budget)
// ============================================================================

export interface PageFitTelemetry {
  wordCount: number;
  charCount: number;
  estimatedPages: number;
  fitStatusLabel: string;
  isMultiPage: boolean;
}

function countContentBlocks(nodes: TipTapJSONNode[]): {
  lineUnits: number;
  pageBreaks: number;
  plainText: string;
} {
  let lineUnits = 0;
  let pageBreaks = 0;
  const textParts: string[] = [];

  const walk = (node: TipTapJSONNode) => {
    if (node.type === 'pageBreak') {
      pageBreaks += 1;
      return;
    }
    if (node.type === 'text' && typeof node.text === 'string') {
      textParts.push(node.text);
      return;
    }
    if (node.type === 'hardBreak') {
      textParts.push('\n');
      lineUnits += 1;
      return;
    }
    if (node.type === 'table') {
      const rows = node.content?.length ?? 1;
      lineUnits += rows * 1.4 + 1;
    } else if (node.type === 'heading') {
      lineUnits += 2.2;
    } else if (node.type === 'paragraph' || node.type === 'listItem') {
      lineUnits += 1.25;
    }
    if (Array.isArray(node.content)) {
      for (const child of node.content) {
        walk(child);
      }
      if (
        node.type === 'paragraph' ||
        node.type === 'heading' ||
        node.type === 'listItem' ||
        node.type === 'tableRow'
      ) {
        textParts.push('\n');
      }
    }
  };

  for (const n of nodes) {
    walk(n);
  }

  return {
    lineUnits,
    pageBreaks,
    plainText: textParts.join('').replace(/\n{3,}/g, '\n\n').trim(),
  };
}

export function computePageFitTelemetry(params: {
  content: TipTapJSONContent;
  pageSettings: DocumentStudioPageSettings;
  measuredPages?: number;
  charCountOverride?: number;
  wordCountOverride?: number;
}): PageFitTelemetry {
  const { content, pageSettings, measuredPages, charCountOverride, wordCountOverride } = params;
  const stats = countContentBlocks(content.content ?? []);
  const trimmed = stats.plainText.trim();
  const wordCount = wordCountOverride ?? (trimmed ? trimmed.split(/\s+/).length : 0);
  const charCount = charCountOverride ?? stats.plainText.length;

  // Estimate budget: A4 portrait ~360 words or ~36 line units per page (with Kop + TTD); F4 ~430 words / ~42 lines
  const wordsPerPage = pageSettings.paperSize === 'f4' ? 430 : 360;
  const linesPerPage = pageSettings.paperSize === 'f4' ? 42 : 35;
  const heuristicPages = Math.max(
    1,
    1 + stats.pageBreaks,
    Math.ceil(Math.max(wordCount / wordsPerPage, stats.lineUnits / linesPerPage)),
  );
  const estimatedPages = Math.max(1, measuredPages ?? heuristicPages);
  const paperLabel = pageSettings.paperSize === 'f4' ? 'F4' : 'A4';
  const isMultiPage = estimatedPages > 1;
  const fitStatusLabel = isMultiPage
    ? `Berpotensi ${estimatedPages} Halaman ${paperLabel}`
    : `Muat 1 Halaman ${paperLabel}`;

  return {
    wordCount,
    charCount,
    estimatedPages,
    fitStatusLabel,
    isMultiPage,
  };
}

// ============================================================================
// 3. SMART VARIABLES (`@`), MAIL-MERGE ENGINE & SCHEMA-SAFE SERIALIZATION
// ============================================================================

export type SmartVariableKey =
  | 'nama_kepala_madrasah'
  | 'nip_kepala'
  | 'tahun_ajaran'
  | 'semester'
  | 'nama_madrasah'
  | 'nama_guru'
  | 'nip'
  | 'jabatan'
  | 'kelas_binaan';

export interface SmartVariableCatalogItem {
  id: string;
  key: SmartVariableKey | string;
  label: string;
  displayName?: string;
  description: string;
  category: 'institusi' | 'penerima' | 'guru' | 'kelas';
  insertMode: 'variable' | 'text';
  samplePreview: string;
  textToInsert?: string;
}

export const SMART_VARIABLE_DISPLAY_LABELS: Record<string, string> = {
  nama_kepala_madrasah: 'Nama Kepala Madrasah',
  nip_kepala: 'NIP Kepala Madrasah',
  tahun_ajaran: 'Tahun Ajaran',
  semester: 'Semester Aktif',
  nama_madrasah: 'Nama Madrasah',
  nama_guru: 'Nama Guru Penerima',
  nip: 'NIP / NPK Guru',
  jabatan: 'Jabatan Guru',
  kelas_binaan: 'Kelas Binaan',
};

const HUMAN_TOKEN_LABELS: Record<string, string> = {
  NOMOR_SURAT: 'Nomor Surat',
  NOMOR_SK: 'Nomor SK',
  PERIHAL: 'Perihal Surat',
  TANGGAL_SURAT: 'Tanggal Surat',
  NAMA_PENERIMA: 'Nama Penerima',
  TUJUAN_SURAT: 'Tujuan Surat',
  NAMA_KEPALA: 'Nama Kepala Madrasah',
  NIP_KEPALA: 'NIP Kepala Madrasah',
  NAMA_MADRASAH: 'Nama Madrasah',
  TANGGAL_TERBIT: 'Tanggal Terbit',
  HARI_TANGGAL: 'Hari & Tanggal',
  WAKTU: 'Waktu Pelaksanaan',
  TEMPAT: 'Tempat',
  AGENDA: 'Agenda Rapat',
  DASAR_SURAT: 'Dasar Surat',
  NAMA_GURU: 'Nama Guru',
  NIP_GURU: 'NIP Guru',
  JABATAN: 'Jabatan',
  UNIT_KERJA: 'Unit Kerja',
  ALAMAT_PENERIMA: 'Alamat Penerima',
  TEMPAT_TANGGAL: 'Tempat & Tanggal',
  TANGGAL_MULAI: 'Tanggal Mulai',
  TANGGAL_SELESAI: 'Tanggal Selesai',
};

export function getSmartVariableDisplayLabel(key: string): string {
  const normalized = key.trim().toLowerCase();
  if (SMART_VARIABLE_DISPLAY_LABELS[normalized]) {
    return SMART_VARIABLE_DISPLAY_LABELS[normalized];
  }
  return formatHumanTokenName(key);
}

export function formatHumanTokenName(rawToken: string): string {
  const clean = rawToken.replace(/^\{\{|\}\}$/g, '').trim();
  if (!clean) return 'Isian Surat';
  const upper = clean.toUpperCase();
  if (HUMAN_TOKEN_LABELS[upper]) return HUMAN_TOKEN_LABELS[upper];
  const lower = clean.toLowerCase();
  if (SMART_VARIABLE_DISPLAY_LABELS[lower]) return SMART_VARIABLE_DISPLAY_LABELS[lower];
  return clean
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export interface SmartVariableResolveOptions {
  recipientTeacher?: Teacher | null;
  documentDate?: string;
  fieldValues?: Record<string, unknown>;
  templateKind?: DocumentKind;
  suggestedDocumentNumber?: string;
  includePreviewSamples?: boolean;
  title?: string;
  counterpartName?: string;
  includeNumberTokens?: boolean;
}

function isResolveOptionsArg(
  arg: Teacher | null | SmartVariableResolveOptions | undefined,
): arg is SmartVariableResolveOptions {
  if (!arg || typeof arg !== 'object') return false;
  return (
    'recipientTeacher' in arg ||
    'documentDate' in arg ||
    'fieldValues' in arg ||
    'templateKind' in arg ||
    'suggestedDocumentNumber' in arg ||
    'includePreviewSamples' in arg ||
    'title' in arg ||
    'counterpartName' in arg ||
    'includeNumberTokens' in arg
  );
}

function resolveArgsToOptions(
  recipientTeacherOrOpts?: Teacher | null | SmartVariableResolveOptions,
  maybeOpts?: SmartVariableResolveOptions,
): SmartVariableResolveOptions {
  if (isResolveOptionsArg(recipientTeacherOrOpts)) {
    return {
      ...recipientTeacherOrOpts,
      ...(maybeOpts ?? {}),
    };
  }
  return {
    ...(maybeOpts ?? {}),
    recipientTeacher: recipientTeacherOrOpts ?? maybeOpts?.recipientTeacher ?? null,
  };
}

export interface HumanTokenSegment {
  kind: 'text' | 'resolved' | 'slot' | 'number';
  text: string;
  key?: string;
}

export function splitTextWithHumanTokens(
  text: string,
  opts?: {
    state?: AppState;
    recipientTeacher?: Teacher | null;
    documentDate?: string;
    fieldValues?: Record<string, unknown>;
    templateKind?: DocumentKind;
    suggestedDocumentNumber?: string;
    numberPlaceholderText?: string;
    includePreviewSamples?: boolean;
    title?: string;
    counterpartName?: string;
  },
): HumanTokenSegment[] {
  if (!text) return [];
  if (!text.includes('{{')) {
    return [{ kind: 'text', text }];
  }
  const valueMap = opts?.state
    ? buildSmartVariableValueMap(opts.state, {
        recipientTeacher: opts.recipientTeacher,
        documentDate: opts.documentDate,
        fieldValues: opts.fieldValues,
        templateKind: opts.templateKind,
        suggestedDocumentNumber: opts.suggestedDocumentNumber,
        includePreviewSamples: opts.includePreviewSamples,
        title: opts.title,
        counterpartName: opts.counterpartName,
      })
    : null;
  const regex = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;
  const segments: HumanTokenSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ kind: 'text', text: text.slice(lastIndex, match.index) });
    }
    const rawKey = match[1].trim();
    const upperKey = rawKey.toUpperCase();
    const lowerKey = rawKey.toLowerCase();

    if (upperKey.startsWith('NOMOR_') || upperKey.startsWith('NO_')) {
      let computedNum = opts?.suggestedDocumentNumber?.trim();
      if (!computedNum && opts?.state && upperKey !== 'NOMOR_SK_RUJUKAN' && upperKey !== 'NOMOR_SURAT_TUGAS' && upperKey !== 'NOMOR_INDUK_SISWA') {
        computedNum = computeNextSequentialNumber({
          state: opts.state,
          kind: opts.templateKind ?? 'SURAT_KELUAR',
          documentDate: opts.documentDate ?? new Date().toISOString().slice(0, 10),
        }).suggestedNumber;
      }
      if (valueMap && lowerKey in valueMap && valueMap[lowerKey].trim()) {
        segments.push({ kind: 'resolved', text: valueMap[lowerKey], key: rawKey });
      } else if (computedNum) {
        segments.push({ kind: 'number', text: computedNum, key: rawKey });
      } else {
        segments.push({
          kind: 'number',
          text: opts?.numberPlaceholderText?.trim() || '........................',
          key: rawKey,
        });
      }
    } else if (valueMap && lowerKey in valueMap) {
      segments.push({ kind: 'resolved', text: valueMap[lowerKey], key: rawKey });
    } else if (opts?.includePreviewSamples) {
      segments.push({ kind: 'resolved', text: formatHumanTokenName(rawKey), key: rawKey });
    } else {
      segments.push({ kind: 'slot', text: '........................', key: rawKey });
    }

    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    segments.push({ kind: 'text', text: text.slice(lastIndex) });
  }
  return segments;
}

export function formatChecklistDetailForUser(detail: string): string {
  if (!detail) return detail;
  return detail
    .replace(/token\s*\{\{\.\.\.\}\}/gi, 'bagian isian yang kosong')
    .replace(/\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g, (_match, rawKey: string) =>
      rawKey === '...' ? 'bagian isian' : formatHumanTokenName(rawKey),
    );
}

export const SMART_VARIABLE_KEYS = new Set<string>([
  'nama_kepala_madrasah',
  'nip_kepala',
  'tahun_ajaran',
  'semester',
  'nama_madrasah',
  'nama_guru',
  'nip',
  'jabatan',
  'kelas_binaan',
]);

export const RECIPIENT_MERGE_KEYS = new Set<string>([
  'nama_guru',
  'nip',
  'jabatan',
  'kelas_binaan',
]);

export function buildSmartVariableCatalog(state: AppState): SmartVariableCatalogItem[] {
  const schoolName = state.settings.schoolName?.trim() || 'Madrasah Tsanawiyah';
  const headName = state.settings.headmasterName?.trim() || 'Kepala Madrasah';
  const headNip = state.settings.headmasterNip?.trim() || '-';
  const academicYear = state.settings.academicYear?.trim() || '2026/2027';
  const semester = state.settings.semester?.trim() || 'Ganjil';

  const baseVariables: SmartVariableCatalogItem[] = [
    {
      id: 'nama_kepala_madrasah',
      key: 'nama_kepala_madrasah',
      label: '{{nama_kepala_madrasah}}',
      displayName: 'Nama Kepala Madrasah',
      description: `Kepala Madrasah (${headName})`,
      category: 'institusi',
      insertMode: 'variable',
      samplePreview: headName,
    },
    {
      id: 'nip_kepala',
      key: 'nip_kepala',
      label: '{{nip_kepala}}',
      displayName: 'NIP Kepala Madrasah',
      description: `NIP Kepala (${headNip})`,
      category: 'institusi',
      insertMode: 'variable',
      samplePreview: headNip,
    },
    {
      id: 'nama_madrasah',
      key: 'nama_madrasah',
      label: '{{nama_madrasah}}',
      displayName: 'Nama Madrasah',
      description: `Nama Madrasah (${schoolName})`,
      category: 'institusi',
      insertMode: 'variable',
      samplePreview: schoolName,
    },
    {
      id: 'tahun_ajaran',
      key: 'tahun_ajaran',
      label: '{{tahun_ajaran}}',
      displayName: 'Tahun Ajaran',
      description: `Tahun Ajaran (${academicYear})`,
      category: 'institusi',
      insertMode: 'variable',
      samplePreview: academicYear,
    },
    {
      id: 'semester',
      key: 'semester',
      label: '{{semester}}',
      displayName: 'Semester Aktif',
      description: `Semester aktif (${semester})`,
      category: 'institusi',
      insertMode: 'variable',
      samplePreview: semester,
    },
    {
      id: 'nama_guru',
      key: 'nama_guru',
      label: '{{nama_guru}}',
      displayName: 'Nama Guru Penerima',
      description: 'Otomatis terisi nama guru pada surat massal',
      category: 'penerima',
      insertMode: 'variable',
      samplePreview: state.teachers[0]?.name ?? 'Nama Guru',
    },
    {
      id: 'nip',
      key: 'nip',
      label: '{{nip}}',
      displayName: 'NIP / NPK Guru',
      description: 'Otomatis terisi NIP/NPK guru penerima',
      category: 'penerima',
      insertMode: 'variable',
      samplePreview: state.teachers[0]?.nip?.trim() || '-',
    },
    {
      id: 'jabatan',
      key: 'jabatan',
      label: '{{jabatan}}',
      displayName: 'Jabatan Guru',
      description: 'Otomatis terisi jabatan guru penerima',
      category: 'penerima',
      insertMode: 'variable',
      samplePreview: state.teachers[0]?.roleTitle?.trim() || 'Guru Mata Pelajaran',
    },
    {
      id: 'kelas_binaan',
      key: 'kelas_binaan',
      label: '{{kelas_binaan}}',
      displayName: 'Kelas Binaan',
      description: 'Otomatis terisi kelas binaan guru',
      category: 'penerima',
      insertMode: 'variable',
      samplePreview: state.classes.map((c) => c.name).slice(0, 2).join(', ') || 'Kelas VII-A',
    },
  ];

  const teacherItems: SmartVariableCatalogItem[] = (state.teachers ?? [])
    .filter((t) => t.isActive !== false)
    .slice(0, 24)
    .map((teacher) => ({
      id: `teacher:${teacher.id}`,
      key: `teacher:${teacher.id}`,
      label: teacher.name,
      displayName: teacher.name,
      description: `${teacher.roleTitle?.trim() || 'Guru Mapel'}${teacher.nip ? ` · NIP ${teacher.nip}` : ''}`,
      category: 'guru',
      insertMode: 'text',
      samplePreview: teacher.name,
      textToInsert: teacher.name,
    }));

  const classItems: SmartVariableCatalogItem[] = (state.classes ?? [])
    .filter((cls) => cls.isActive !== false)
    .slice(0, 24)
    .map((cls) => ({
      id: `class:${cls.id}`,
      key: `class:${cls.id}`,
      label: `Kelas ${cls.name}`,
      displayName: `Kelas ${cls.name}`,
      description: `Tingkat ${cls.level} · Rombel Master`,
      category: 'kelas',
      insertMode: 'text',
      samplePreview: cls.name,
      textToInsert: `Kelas ${cls.name}`,
    }));

  return [...baseVariables, ...teacherItems, ...classItems];
}

function normalizeTokenKey(rawKey: string): string {
  return rawKey.trim().toLowerCase();
}

function pickStrValue(val: unknown): string {
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'number' && Number.isFinite(val)) return String(val);
  return '';
}

function getTeacherAssignedClassesLabel(state: AppState, teacher?: Teacher | null): string {
  if (!teacher) {
    return state.classes[0]?.name ? `Kelas ${state.classes[0].name}` : '-';
  }
  const classIds = new Set<string>();
  const latestVersion = state.history?.[state.history.length - 1];
  const entries = latestVersion?.entries?.length
    ? latestVersion.entries
    : state.activeSchedule ?? [];
  for (const e of entries) {
    if (e.teacherId === teacher.id && e.classId) classIds.add(e.classId);
  }
  if (classIds.size === 0) {
    for (const req of state.requirements ?? []) {
      if (req.teacherId === teacher.id && req.classId) classIds.add(req.classId);
    }
  }
  const classNames = (state.classes ?? [])
    .filter((c) => classIds.has(c.id))
    .map((c) => c.name);
  if (classNames.length > 0) return classNames.join(', ');
  return '-';
}

function getTeacherPrimarySubjectsLabel(state: AppState, teacher?: Teacher | null): string {
  if (!teacher) {
    return state.subjects?.[0]?.name?.trim() || 'Mata Pelajaran Kurikulum Madrasah';
  }
  const subjectIds = new Set<string>();
  for (const req of state.requirements ?? []) {
    if (req.teacherId === teacher.id && req.subjectId) subjectIds.add(req.subjectId);
  }
  const names = (state.subjects ?? [])
    .filter((s) => subjectIds.has(s.id))
    .map((s) => s.name);
  if (names.length > 0) return names.join(', ');
  return state.subjects?.[0]?.name?.trim() || 'Sesuai SK Pembagian Tugas Mengajar';
}

export function buildSmartVariableValueMap(
  state: AppState,
  recipientTeacherOrOpts?: Teacher | null | SmartVariableResolveOptions,
  maybeOpts?: SmartVariableResolveOptions,
): Record<string, string> {
  const opts = resolveArgsToOptions(recipientTeacherOrOpts, maybeOpts);
  const fv = opts.fieldValues ?? {};
  const activeTeachers = (state.teachers ?? []).filter((t) => t.isActive !== false);
  const teacher = opts.recipientTeacher ?? activeTeachers[0] ?? state.teachers?.[0] ?? null;
  const secondTeacher = activeTeachers[1] ?? state.teachers?.[1] ?? teacher;

  const schoolName = state.settings.schoolName?.trim() || 'Madrasah Tsanawiyah';
  const city = state.settings.city?.trim() || 'Kota Madrasah';
  const headTitle = state.settings.headmasterTitle?.trim() || 'Kepala Madrasah';
  const headName = state.settings.headmasterName?.trim() || 'Kepala Madrasah';
  const headNip = state.settings.headmasterNip?.trim() || '';
  const wakaName = state.settings.curriculumLeaderName?.trim() || headName;
  const wakaTitle = state.settings.curriculumLeaderTitle?.trim() || 'Wakil Kepala Bidang Kurikulum';
  const wakaNip = state.settings.curriculumLeaderNip?.trim() || '';
  const academicYear = state.settings.academicYear?.trim() || '2026/2027';
  const semester = state.settings.semester?.trim() || 'Ganjil';

  const delegationMode = pickStrValue(fv.penandatangan_mode).toLowerCase();
  const delegasiNama = pickStrValue(fv.penandatangan_delegasi_nama) || wakaName;
  const delegasiJabatan = pickStrValue(fv.penandatangan_delegasi_jabatan) || wakaTitle;
  const delegasiNip = pickStrValue(fv.penandatangan_delegasi_nip) || wakaNip;

  const resolvedSignatoryTitle =
    delegationMode === 'an'
      ? `a.n. ${headTitle}\n${delegasiJabatan}`
      : delegationMode === 'plt'
        ? `Plt. ${headTitle}`
        : headTitle;
  const resolvedSignatoryName =
    delegationMode === 'an' || delegationMode === 'plt' ? delegasiNama : headName;
  const resolvedSignatoryNipRaw =
    delegationMode === 'an' || delegationMode === 'plt' ? delegasiNip : headNip;
  const resolvedSignatoryNipLine = resolvedSignatoryNipRaw ? `NIP. ${resolvedSignatoryNipRaw}` : '';

  const isoDate =
    opts.documentDate?.trim() ||
    pickStrValue(fv.documentDate) ||
    new Date().toISOString().slice(0, 10);
  const longDate = formatIndonesianDate(isoDate);
  const dayDate = (() => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
    if (!m) return longDate;
    const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    const dayName = Number.isNaN(dt.getTime()) ? '' : days[dt.getUTCDay()] ?? '';
    return dayName ? `${dayName}, ${longDate}` : longDate;
  })();

  const latestVersion = state.history?.[state.history.length - 1];
  const scheduleLabel = latestVersion
    ? `${latestVersion.label} (Versi ${latestVersion.version})`
    : `Jadwal Pelajaran TA ${academicYear}`;

  const firstClassName = state.classes?.[0]?.name?.trim() || 'VII-A';
  const secondClassName = state.classes?.[1]?.name?.trim() || 'VII-B';
  const firstSubjectName = state.subjects?.[0]?.name?.trim() || 'Al-Qur’an Hadis';
  const secondSubjectName = state.subjects?.[1]?.name?.trim() || 'Matematika';

  const sample = Boolean(opts.includePreviewSamples);
  const blankOrSample = (fieldVal: string, sampleText: string, neutralFallback = '........................') =>
    fieldVal || (sample ? sampleText : neutralFallback);

  const map: Record<string, string> = {
    // 1. Institutional & Signatory
    nama_kepala_madrasah: headName,
    nama_kepala: headName,
    nip_kepala: headNip || '-',
    nip_kepala_madrasah: headNip ? `NIP. ${headNip}` : '',
    jabatan_kepala_madrasah: headTitle,
    jabatan_penandatangan: resolvedSignatoryTitle,
    jabatan_penandatangan_opsional: resolvedSignatoryTitle,
    nama_penandatangan: resolvedSignatoryName,
    nip_atau_npk_penandatangan: resolvedSignatoryNipLine,
    jabatan_pengirim: resolvedSignatoryTitle,
    tahun_ajaran: academicYear,
    semester,
    nama_madrasah: schoolName,
    unit_kerja: schoolName,
    email_madrasah: state.settings.email?.trim() || '-',
    telepon_madrasah: state.settings.phone?.trim() || '-',
    nama_waka_kurikulum: wakaName,

    // 2. Teacher / Recipient
    nama_guru: teacher?.name?.trim() || 'Nama Guru',
    nip: teacher?.nip?.trim() || '-',
    nip_guru: teacher?.nip?.trim() || teacher?.code?.trim() || '-',
    identitas_kepegawaian_guru: teacher?.nip?.trim() || teacher?.code?.trim() || '-',
    jabatan: teacher?.roleTitle?.trim() || 'Guru Mata Pelajaran',
    kelas_binaan: getTeacherAssignedClassesLabel(state, teacher),
    mapel_diampunya: getTeacherPrimarySubjectsLabel(state, teacher),
    uraian_tugas_guru: blankOrSample(
      pickStrValue(fv.uraian_tugas),
      `Melaksanakan pembelajaran ${getTeacherPrimarySubjectsLabel(state, teacher)} sesuai jadwal resmi`,
    ),
    nama_pegawai: teacher?.name?.trim() || 'Pegawai Madrasah',
    jabatan_pegawai: teacher?.roleTitle?.trim() || 'Pendidik / Tenaga Kependidikan',
    nip_pejabat: headNip ? `NIP. ${headNip}` : '-',

    // 3. Dates & Locations
    tanggal_surat: longDate,
    tanggal_terbit: longDate,
    tanggal_nota: longDate,
    tanggal_mulai: pickStrValue(fv.tanggal_mulai) ? formatIndonesianDate(pickStrValue(fv.tanggal_mulai)) : longDate,
    tanggal_selesai: pickStrValue(fv.tanggal_selesai) ? formatIndonesianDate(pickStrValue(fv.tanggal_selesai)) : longDate,
    tanggal_tugas: pickStrValue(fv.tanggal_dinas) ? formatIndonesianDate(pickStrValue(fv.tanggal_dinas)) : dayDate,
    tanggal_kegiatan: pickStrValue(fv.detail_kegiatan) || dayDate,
    hari_tanggal: dayDate,
    hari_tanggal_rapat: pickStrValue(fv.waktu_rapat) || pickStrValue(fv.waktu_tempat) || dayDate,
    hari_tanggal_ba: pickStrValue(fv.tanggal_ba) ? formatIndonesianDate(pickStrValue(fv.tanggal_ba)) : dayDate,
    hari_tanggal_sesi: dayDate,
    hari_tanggal_pertemuan: pickStrValue(fv.jadwal_pertemuan) || dayDate,
    tempat_tanggal: `${city}, ${longDate}`,
    periode_tmt: pickStrValue(fv.tmt_berlaku) ? formatIndonesianDate(pickStrValue(fv.tmt_berlaku)) : longDate,
    tmt_mengajar: pickStrValue(fv.tmt_mengajar) ? formatIndonesianDate(pickStrValue(fv.tmt_mengajar)) : longDate,
    periode_ujian: pickStrValue(fv.periode_ujian) || `${longDate}`,
    waktu: pickStrValue(fv.pukul_rapat) || '08.00 WIB s.d. selesai',
    waktu_sesi: pickStrValue(fv.waktu_sesi) || '08.00 – 11.30 WIB',
    waktu_panggilan: pickStrValue(fv.waktu_panggilan) || `${dayDate}, pukul 09.00 WIB`,
    waktu_tempat_rapat: pickStrValue(fv.waktu_tempat) || `${dayDate}, Ruang Rapat ${schoolName}`,
    pukul_rapat: pickStrValue(fv.pukul_rapat) || '08.30 WIB s.d. selesai',
    pukul_tugas: pickStrValue(fv.pukul_tugas) || '08.00 WIB s.d. selesai',
    pukul_pertemuan: '08.30 WIB s.d. selesai',
    tempat: pickStrValue(fv.tempat_rapat) || `Ruang Rapat ${schoolName}`,
    tempat_rapat: pickStrValue(fv.tempat_rapat) || `Ruang Rapat ${schoolName}`,
    tempat_acara: `Aula ${schoolName}`,
    tempat_pertemuan: `Ruang Pertemuan ${schoolName}`,
    tempat_tujuan: pickStrValue(fv.tempat_tujuan) || 'Kantor Kementerian Agama Setempat',
    lokasi_ba: pickStrValue(fv.lokasi_ba) || schoolName,
    lokasi_kegiatan: pickStrValue(fv.lokasi) || schoolName,
    lokasi_mitra: 'Tempat',
    ruang_ujian: pickStrValue(fv.ruang_ujian) || 'Ruang 01 – 06',
    ruang_konsultasi: `Ruang BK / Kantor ${schoolName}`,

    // 4. Correspondence & Content
    perihal: pickStrValue(fv.perihal) || opts.title?.trim() || (sample ? 'Undangan Rapat Koordinasi Akademik' : 'Perihal Surat Dinas'),
    perihal_rapat: pickStrValue(fv.agenda_rapat) ? `Undangan ${pickStrValue(fv.agenda_rapat)}` : 'Undangan Rapat Dinas Madrasah',
    hal_nota: pickStrValue(fv.hal_nota) || opts.title?.trim() || 'Koordinasi Akademik Internal',
    sifat_surat: pickStrValue(fv.sifat_surat) || 'Biasa',
    sifat_nota: pickStrValue(fv.sifat_nota) || 'Biasa',
    lampiran: pickStrValue(fv.lampiran) || '-',
    penerima_undangan: pickStrValue(fv.kepada) || 'Bapak/Ibu Dewan Guru dan Tenaga Kependidikan',
    nama_penerima: opts.counterpartName?.trim() || pickStrValue(fv.penerima) || pickStrValue(fv.kepada) || teacher?.name?.trim() || 'Penerima Surat',
    tujuan_surat: pickStrValue(fv.instansi_tujuan) || pickStrValue(fv.kepada) || 'Pihak Terkait',
    alamat_tujuan: pickStrValue(fv.alamat_tujuan) || 'Tempat',
    instansi_penerima: pickStrValue(fv.penerima) || pickStrValue(fv.instansi_tujuan) || 'Kepala Kantor Kementerian Agama',
    instansi_calon_mitra: blankOrSample(pickStrValue(fv.instansi_mitra), 'Lembaga Mitra Pendidikan'),
    instansi_penyelenggara: pickStrValue(fv.penyelenggara) || schoolName,
    penyelenggara: pickStrValue(fv.penyelenggara) || schoolName,
    pejabat_instansi_tujuan: blankOrSample(pickStrValue(fv.instansi_tujuan), 'Kepala Kantor Kementerian Agama'),
    pejabat_penerima_internal: blankOrSample(pickStrValue(fv.yth_internal), wakaTitle),
    pejabat_pengirim_internal: blankOrSample(pickStrValue(fv.dari_internal), headTitle),
    jabatan_pengirim_internal: pickStrValue(fv.dari_internal) || headTitle,
    pejabat_yang_ditemui: blankOrSample(pickStrValue(fv.menemui), 'Wali Kelas / Guru BK'),
    pokok_isi_surat_dinas: blankOrSample(
      pickStrValue(fv.isi_pokok),
      `Sehubungan dengan kelancaran agenda akademik Semester ${semester} Tahun Ajaran ${academicYear}, bersama ini kami sampaikan permohonan koordinasi dan tindak lanjut sesuai ketentuan berlaku.`,
    ),
    pokok_pemberitahuan_kepada_orang_tua: blankOrSample(
      pickStrValue(fv.isi_pemberitahuan),
      `Dengan hormat, kami informasikan jadwal kegiatan pembelajaran serta evaluasi hasil belajar putra/putri Bapak/Ibu untuk Semester ${semester} Tahun Ajaran ${academicYear}.`,
    ),
    isi_koordinasi_internal_madrasah: blankOrSample(
      pickStrValue(fv.isi_nota),
      `Mohon koordinasi persiapan perangkat pembelajaran dan pembagian jadwal Semester ${semester} Tahun Ajaran ${academicYear}.`,
    ),
    isi_naskah_dokumen: 'Tuliskan isi naskah dokumen resmi madrasah pada bagian ini.',
    judul_dokumen_bebas: pickStrValue(fv.judul_dokumen) || opts.title?.trim() || 'SURAT DINAS MADRASAH',
    sasaran_pengumuman: pickStrValue(fv.sasaran) || 'seluruh warga madrasah',
    sasaran_peserta: `Pendidik dan Peserta Didik ${schoolName}`,
    sasaran_kelas: pickStrValue(fv.sasaran_orang_tua) || `Orang Tua/Wali Peserta Didik Kelas ${firstClassName}`,
    kelas_sasaran: pickStrValue(fv.sasaran_wali) || `Orang Tua/Wali Kelas ${firstClassName}`,
    topik_pemberitahuan: pickStrValue(fv.topik) || opts.title?.trim() || 'Pelaksanaan Kegiatan Akademik Madrasah',
    tema_materi: blankOrSample(pickStrValue(fv.tema_materi), 'Penguatan Implementasi Kurikulum Merdeka'),
    agenda: pickStrValue(fv.agenda) || 'Rapat Evaluasi Pembelajaran & Pembinaan Akademik',
    agenda_rapat: pickStrValue(fv.agenda_rapat) || pickStrValue(fv.judul_rapat) || 'Rapat Koordinasi Akademik Madrasah',
    agenda_kegiatan_dinas: blankOrSample(pickStrValue(fv.agenda), 'Koordinasi Penyelenggaraan Program Pendidikan'),
    agenda_pertemuan_wali: blankOrSample(pickStrValue(fv.agenda), 'Penyampaian Program Pembelajaran Semester Berjalan'),
    judul_rapat: blankOrSample(pickStrValue(fv.judul_rapat), 'Rapat Dewan Guru Awal Semester'),
    dasar_surat: pickStrValue(fv.dasar_surat) || 'Program Kerja Tahunan Madrasah',
    dasar_penugasan: pickStrValue(fv.dasar_surat) || 'program kerja dan kebutuhan kedinasan madrasah',
    dasar_pertimbangan_rekomendasi: blankOrSample(
      pickStrValue(fv.dasar_pertimbangan),
      'memiliki dedikasi, kompetensi, serta rekam jejak kinerja yang sangat baik di lingkungan madrasah',
    ),
    keperluan_surat: pickStrValue(fv.keperluan) || 'kelengkapan administrasi yang bersangkutan',
    keperluan_siswa: pickStrValue(fv.keperluan) || 'kelengkapan administrasi peserta didik',
    ruang_lingkup_kerja_sama: blankOrSample(
      pickStrValue(fv.ruang_lingkup),
      'pengembangan mutu pendidikan, pelatihan kompetensi, serta pendampingan kegiatan siswa',
    ),
    pihak_pertama: blankOrSample(pickStrValue(fv.pihak_pertama), headName),
    pihak_kedua: blankOrSample(pickStrValue(fv.pihak_kedua), secondTeacher?.name || 'Petugas Terkait'),
    nama_pihak_kedua: pickStrValue(fv.pihak_kedua) || secondTeacher?.name || 'Penerima / Petugas',
    pihak_pemberi_izin: blankOrSample(pickStrValue(fv.pihak_tujuan), 'Pimpinan Instansi / Mitra Terkait'),
    nama_pihak_menyatakan: blankOrSample(pickStrValue(fv.pihak_menyatakan), teacher?.name || headName),
    jabatan_pihak_menyatakan: pickStrValue(fv.keperluan_pernyataan) || `Unsur ${schoolName}`,
    butir_keputusan_1: pickStrValue(fv.hasil_keputusan) || 'Menetapkan pembagian tugas dan agenda pelaksanaan kegiatan sesuai kesepakatan rapat.',
    butir_keputusan_2: 'Keputusan mulai berlaku sejak tanggal ditetapkan.',
    butir_pernyataan_1: pickStrValue(fv.isi_pernyataan) || 'Data yang disampaikan adalah benar dan dapat dipertanggungjawabkan.',
    butir_pernyataan_2: 'Apabila di kemudian hari ditemukan ketidaksesuaian, saya bersedia mempertanggungjawabkannya sesuai ketentuan.',
    poin_ketentuan_1: pickStrValue(fv.rincian) || 'Ketentuan ini berlaku bagi seluruh warga madrasah sejak tanggal ditetapkan.',
    poin_ketentuan_2: 'Hal-hal yang belum diatur akan disampaikan melalui pemberitahuan resmi berikutnya.',

    // 5. Academic, Schedule, Exams & Students
    nama_kegiatan: pickStrValue(fv.nama_kegiatan) || pickStrValue(fv.nama_kepanitiaan) || opts.title?.trim() || 'Kegiatan Peningkatan Mutu Pendidik',
    nama_acara: pickStrValue(fv.tema_materi) || opts.title?.trim() || 'Workshop Penguatan Kompetensi Pendidik',
    nama_pelatihan: pickStrValue(fv.nama_kegiatan) || 'Bimbingan Teknis Kurikulum Madrasah',
    nama_ujian: pickStrValue(fv.jenis_ujian) || pickStrValue(fv.nama_ujian) || 'Asesmen Sumatif Akhir Semester',
    versi_jadwal_terbit: scheduleLabel,
    nomor_sk_rujukan: pickStrValue(fv.nomor_sk_rujukan) || 'Penetapan Kepala Madrasah yang berlaku',
    nomor_surat_tugas: pickStrValue(fv.nomor_surat_tugas) || '-',
    nama_kelas: pickStrValue(fv.kelas_id) || firstClassName,
    nama_mapel: pickStrValue(fv.mapel) || firstSubjectName,
    nama_siswa: blankOrSample(pickStrValue(fv.nama_siswa), 'Ahmad Zaki Al-Faruq'),
    nama_lengkap_siswa: blankOrSample(pickStrValue(fv.nama_siswa), 'Ahmad Zaki Al-Faruq'),
    nomor_induk_siswa: blankOrSample(pickStrValue(fv.nisn), '0094812345'),
    ttl_siswa: blankOrSample(pickStrValue(fv.ttl_siswa), `${city}, 14 Mei 2012`),
    nama_ketua_panitia: teacher?.name?.trim() || 'Ketua Panitia',
    nama_sekretaris_panitia: secondTeacher?.name?.trim() || 'Sekretaris Panitia',
    nama_pengawas_1: teacher?.name?.trim() || 'Pengawas Ruang I',
    nama_pengawas_2: secondTeacher?.name?.trim() || 'Pengawas Ruang II',
    pimpinan_rapat: headName,
    nama_notulis: secondTeacher?.name?.trim() || 'Notulis Rapat',
    nama_pelaksana: teacher?.name?.trim() || 'Pelaksana Tugas',
    nama_atau_instansi_narasumber: blankOrSample(pickStrValue(fv.narasumber), 'Pengawas Madrasah Kemenag'),
    nama_yang_direkomendasikan: blankOrSample(pickStrValue(fv.subjek_rekomendasi), teacher?.name || 'Kandidat Rekomendasi'),
    status_penerima_rekomendasi: pickStrValue(fv.status_penerima) || `Pendidik / Warga ${schoolName}`,
    program_tujuan_rekomendasi: blankOrSample(pickStrValue(fv.tujuan_program), 'Program Pengembangan Keprofesian Berkelanjutan'),
    latar_belakang_dan_tujuan_kegiatan:
      pickStrValue(fv.pelaksanaan) ||
      `Laporan ini disusun sebagai bentuk pertanggungjawaban pelaksanaan kegiatan di lingkungan ${schoolName}.`,
    ringkasan_materi_dan_rencana_diseminasi: blankOrSample(
      pickStrValue(fv.ringkasan_materi),
      'Materi diseminasi telah disampaikan kepada dewan guru dan diterapkan pada perangkat pembelajaran semester berjalan.',
    ),
    catatan_kejadian_khusus: pickStrValue(fv.kejadian_khusus) || 'Pelaksanaan berlangsung tertib, aman, dan lancar tanpa kendala berarti.',
    jumlah_hadir: pickStrValue(fv.rekap_peserta) || 'Seluruh peserta terdaftar hadir',
    jumlah_peserta: pickStrValue(fv.jumlah_peserta) || 'seluruh',
    jumlah_terdaftar: 'lengkap',
    persen_hadir_1: '100%',
    persen_hadir_2: '98%',
    jumlah_1: '24',
    jumlah_2: '24',
    evaluasi_1: 'Ketercapaian program berjalan sangat baik sesuai target semester',
    indikator_1: 'Kehadiran dan ketuntasan administrasi pembelajaran',
    target_1: '100%',
    realisasi_1: '96%',
    tindak_lanjut_1: 'Penyusunan perangkat ajar dan pemetaan jam mengajar',
    tindak_lanjut_2: 'Monitoring pelaksanaan KBM pekan pertama',
    pj_tindak_lanjut_1: wakaTitle,
    pj_tindak_lanjut_2: 'Koordinator Kurikulum',
    tenggat_1: longDate,
    tenggat_2: longDate,
    kondisi_1: 'Baik & Lengkap',
    kondisi_2: 'Baik & Terverifikasi',
    keterangan_1: 'Siap digunakan',
    keterangan_2: 'Terarsip',
    objek_item_1: 'Perangkat Kurikulum & Jadwal Pelajaran Resmi',
    objek_item_2: 'Berita Acara Serah Terima Administrasi',
    nama_berkas_1: 'Dokumen Jadwal & Pembagian Tugas',
    nama_berkas_2: 'Daftar Hadir & Rekap Evaluasi',
    data: 'Terlampir sesuai arsip resmi madrasah',

    // 6. Indexed participant/teacher/room slots
    nama_guru_1: teacher?.name?.trim() || 'Guru I',
    nama_guru_2: secondTeacher?.name?.trim() || 'Guru II',
    mapel_guru_1: getTeacherPrimarySubjectsLabel(state, teacher),
    mapel_guru_2: secondSubjectName,
    rombel_guru_1: firstClassName,
    rombel_guru_2: secondClassName,
    total_jp_1: '24',
    total_jp_2: '24',
    nama_peserta_1: teacher?.name?.trim() || 'Peserta I',
    nama_peserta_2: secondTeacher?.name?.trim() || 'Peserta II',
    jabatan_peserta_1: teacher?.roleTitle?.trim() || 'Pendidik',
    jabatan_peserta_2: secondTeacher?.roleTitle?.trim() || 'Pendidik',
    identitas_peserta_1: teacher?.nip?.trim() || teacher?.code?.trim() || '-',
    identitas_peserta_2: secondTeacher?.nip?.trim() || secondTeacher?.code?.trim() || '-',
    peserta_1: teacher?.name?.trim() || 'Peserta I',
    peserta_2: secondTeacher?.name?.trim() || 'Peserta II',
    jabatan_asal_1: teacher?.roleTitle?.trim() || 'Pendidik',
    jabatan_asal_2: secondTeacher?.roleTitle?.trim() || 'Pendidik',
    jabatan_tambahan_1: 'Koordinator Kurikulum',
    jabatan_tambahan_2: 'Sekretaris Pelaksana',
    unit_rombel_1: schoolName,
    unit_rombel_2: schoolName,
    rombel_1: firstClassName,
    rombel_2: secondClassName,
    ruang_1: 'Ruang 01',
    ruang_2: 'Ruang 02',
  };

  if (opts.suggestedDocumentNumber?.trim()) {
    const num = opts.suggestedDocumentNumber.trim();
    map.nomor_surat = num;
    map.no_surat = num;
    map.nomor_sk = num;
    map.no_sk = num;
    map.nomor_berita_acara = num;
    map.nomor_laporan = num;
    map.nomor_nota_dinas = num;
    map.nomor_notulan = num;
    map.nomor_notula = num;
    map.nomor_dokumen = num;
    map.no_dokumen = num;
  }

  return map;
}

export function resolveSmartVariablesInText(
  text: string,
  state: AppState,
  recipientTeacherOrOpts?: Teacher | null | SmartVariableResolveOptions,
  maybeOpts?: SmartVariableResolveOptions,
): string {
  if (!text || !text.includes('{{')) return text;
  const map = buildSmartVariableValueMap(state, recipientTeacherOrOpts, maybeOpts);
  return text.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (full, rawKey: string) => {
    const key = normalizeTokenKey(rawKey);
    return key in map ? map[key] : full;
  });
}

/**
 * Converts live Mention nodes into canonical `{{key}}` text nodes so `validateTipTapContent`,
 * `FinalizationSlideDrawer`, and `pdfRenderer` stay 100% compatible without editing `src/domain/`.
 */
export function normalizeStudioContentForPersistence(doc: TipTapJSONContent): TipTapJSONContent {
  const transformNodes = (nodes: TipTapJSONNode[] | undefined): TipTapJSONNode[] | undefined => {
    if (!Array.isArray(nodes)) return nodes;
    const out: TipTapJSONNode[] = [];
    for (const node of nodes) {
      if (node.type === 'mention') {
        const rawId = typeof node.attrs?.id === 'string' ? node.attrs.id.trim() : '';
        const fallbackLabel =
          typeof node.attrs?.label === 'string'
            ? node.attrs.label.replace(/^\{\{|\}\}$/g, '').trim()
            : '';
        const key = rawId || fallbackLabel || 'variabel';
        const asText = `{{${key}}}`;
        const prev = out[out.length - 1];
        if (prev && prev.type === 'text' && !prev.marks?.length && typeof prev.text === 'string') {
          prev.text += asText;
        } else {
          out.push({ type: 'text', text: asText });
        }
        continue;
      }
      if (Array.isArray(node.content)) {
        out.push({
          ...node,
          content: transformNodes(node.content),
        });
      } else {
        out.push(node);
      }
    }
    return out;
  };

  return {
    type: 'doc',
    content: transformNodes(doc.content) ?? [],
  };
}

/**
 * Hydrates canonical `{{known_var}}` text patterns into interactive TipTap `mention` nodes
 * for display inside `JewelRichTextEditor`.
 */
export function hydrateMentionNodesInContent(
  doc: TipTapJSONContent,
  options?: { includeNumberTokens?: boolean },
): TipTapJSONContent {
  const includeExtendedTokens = Boolean(options?.includeNumberTokens);
  const splitTextWithMentions = (node: TipTapJSONNode): TipTapJSONNode[] => {
    if (node.type !== 'text' || typeof node.text !== 'string' || !node.text.includes('{{')) {
      return [node];
    }
    const text = node.text;
    const regex = includeExtendedTokens
      ? /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g
      : /\{\{\s*([a-z0-9_]+)\s*\}\}/g;
    const result: TipTapJSONNode[] = [];
    let lastIdx = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      const key = match[1];
      const lowerKey = key.toLowerCase();
      const shouldHydrate =
        SMART_VARIABLE_KEYS.has(key) ||
        (includeExtendedTokens &&
          (SMART_VARIABLE_KEYS.has(lowerKey) ||
            key.toUpperCase().startsWith('NOMOR_') ||
            key.toUpperCase().startsWith('NO_') ||
            /^[A-Z][A-Z0-9_]+$/.test(key)));
      if (!shouldHydrate) continue;
      if (match.index > lastIdx) {
        result.push({
          ...node,
          text: text.slice(lastIdx, match.index),
        });
      }
      result.push({
        type: 'mention',
        attrs: {
          id: key,
          label: getSmartVariableDisplayLabel(key),
        },
      });
      lastIdx = match.index + match[0].length;
    }
    if (lastIdx === 0) return [node];
    if (lastIdx < text.length) {
      result.push({
        ...node,
        text: text.slice(lastIdx),
      });
    }
    return result;
  };

  const transformNodes = (nodes: TipTapJSONNode[] | undefined): TipTapJSONNode[] | undefined => {
    if (!Array.isArray(nodes)) return nodes;
    const out: TipTapJSONNode[] = [];
    for (const node of nodes) {
      if (node.type === 'text') {
        out.push(...splitTextWithMentions(node));
      } else if (Array.isArray(node.content)) {
        out.push({
          ...node,
          content: transformNodes(node.content),
        });
      } else {
        out.push(node);
      }
    }
    return out;
  };

  return {
    type: 'doc',
    content: transformNodes(doc.content) ?? [],
  };
}

/**
 * Resolves all smart variable chips/tokens in a TipTapJSONContent document for live preview or mail-merge.
 */
export function resolveSmartVariablesInContent(
  doc: TipTapJSONContent,
  state: AppState,
  recipientTeacherOrOpts?: Teacher | null | SmartVariableResolveOptions,
  maybeOpts?: SmartVariableResolveOptions,
): TipTapJSONContent {
  const canonical = normalizeStudioContentForPersistence(doc);
  const transformNodes = (nodes: TipTapJSONNode[] | undefined): TipTapJSONNode[] | undefined => {
    if (!Array.isArray(nodes)) return nodes;
    return nodes.map((node) => {
      if (node.type === 'text' && typeof node.text === 'string') {
        return {
          ...node,
          text: resolveSmartVariablesInText(
            node.text,
            state,
            recipientTeacherOrOpts,
            maybeOpts,
          ),
        };
      }
      if (Array.isArray(node.content)) {
        return {
          ...node,
          content: transformNodes(node.content),
        };
      }
      return node;
    });
  };
  return {
    type: 'doc',
    content: transformNodes(canonical.content) ?? [],
  };
}

export function containsRecipientVariables(doc: TipTapJSONContent): boolean {
  let found = false;
  const walk = (node: TipTapJSONNode) => {
    if (found) return;
    if (node.type === 'mention') {
      const key = normalizeTokenKey(String(node.attrs?.id ?? ''));
      if (RECIPIENT_MERGE_KEYS.has(key)) {
        found = true;
        return;
      }
    }
    if (node.type === 'text' && typeof node.text === 'string') {
      for (const m of node.text.matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g)) {
        if (RECIPIENT_MERGE_KEYS.has(normalizeTokenKey(m[1]))) {
          found = true;
          return;
        }
      }
    }
    if (Array.isArray(node.content)) {
      for (const child of node.content) {
        walk(child);
      }
    }
  };
  for (const child of doc.content ?? []) {
    walk(child);
  }
  return found;
}

// ============================================================================
// 4. SCHEDULE BRIDGE & TATA NASKAH DINAS STRUCTURED BLOCKS
// ============================================================================

function makePara(
  text: string,
  opts?: { bold?: boolean; italic?: boolean; underline?: boolean; align?: 'left' | 'center' | 'right' | 'justify' },
): TipTapJSONNode {
  const attrs = opts?.align ? { textAlign: opts.align } : undefined;
  if (!text) {
    return { type: 'paragraph', ...(attrs ? { attrs } : {}) };
  }
  const marks: Array<{ type: string }> = [];
  if (opts?.bold) marks.push({ type: 'bold' });
  if (opts?.italic) marks.push({ type: 'italic' });
  if (opts?.underline) marks.push({ type: 'underline' });
  return {
    type: 'paragraph',
    ...(attrs ? { attrs } : {}),
    content: [
      {
        type: 'text',
        text,
        ...(marks.length > 0 ? { marks } : {}),
      },
    ],
  };
}

/**
 * Pulls real teacher workload data from SIGNAL's active/published/draft/requirements schedule store
 * and builds an official TipTap table node with summary row.
 */
export function buildTeacherWorkloadTableNodes(state: AppState): {
  nodes: TipTapJSONNode[];
  sourceLabel: string;
  teacherCount: number;
  totalJP: number;
} {
  const teachers = (state.teachers ?? []).filter((t) => t.isActive !== false);
  const subjectNameById = new Map((state.subjects ?? []).map((s) => [s.id, s.name]));
  const classNameById = new Map((state.classes ?? []).map((c) => [c.id, c.name]));

  const publishedRes = resolveWorkloadSource(state, 'PUBLISHED');
  const draftRes = publishedRes.entries.length > 0 ? publishedRes : resolveWorkloadSource(state, 'DRAFT');
  const periodMinutes = state.settings.periodMinutes ?? 40;
  const activeDays = state.settings.activeDays?.length
    ? state.settings.activeDays
    : (['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'] as const);
  const defaultMaxJP = state.settings.maxWeeklyJP ?? 24;

  interface WorkloadRow {
    name: string;
    role: string;
    subjects: string;
    classes: string;
    jp: number;
  }

  let sourceLabel = 'Alokasi Kebutuhan JP';
  let rows: WorkloadRow[] = [];

  if (draftRes.entries.length > 0) {
    sourceLabel =
      publishedRes.entries.length > 0 && publishedRes.selectedVersion
        ? `Jadwal Resmi v${publishedRes.selectedVersion.version.version}`
        : 'Draft Jadwal Aktif';
    const stats = aggregateTeacherWorkloadFromEntries(
      teachers,
      draftRes.entries,
      activeDays,
      periodMinutes,
      defaultMaxJP,
    );
    rows = stats
      .filter((s) => s.totalJP > 0)
      .map((s) => ({
        name: s.teacher.name,
        role: s.teacher.roleTitle?.trim() || 'Guru Mapel',
        subjects:
          s.subjectsTaught
            .map((id) => subjectNameById.get(id) ?? id)
            .filter(Boolean)
            .join(', ') || '-',
        classes:
          s.classesTaught
            .map((id) => classNameById.get(id) ?? id)
            .filter(Boolean)
            .join(', ') || '-',
        jp: s.totalJP,
      }));
  }

  if (rows.length === 0) {
    const reqStats = aggregateTeacherWorkloadFromRequirements(teachers, state);
    const nonZero = reqStats.filter((s) => s.plannedJP > 0);
    const chosen = nonZero.length > 0 ? nonZero : reqStats;
    rows = chosen.map((s) => ({
      name: s.teacher.name,
      role: s.teacher.roleTitle?.trim() || 'Guru Mapel',
      subjects:
        s.subjectsPlanned
          .map((id) => subjectNameById.get(id) ?? id)
          .filter(Boolean)
          .join(', ') || '-',
      classes:
        s.classesPlanned
          .map((id) => classNameById.get(id) ?? id)
          .filter(Boolean)
          .join(', ') || '-',
      jp: s.plannedJP,
    }));
  }

  const totalJP = rows.reduce((acc, r) => acc + r.jp, 0);

  const headerRow: TipTapJSONNode = {
    type: 'tableRow',
    content: [
      { type: 'tableHeader', content: [makePara('No', { bold: true, align: 'center' })] },
      { type: 'tableHeader', content: [makePara('Nama Guru / NIP', { bold: true })] },
      { type: 'tableHeader', content: [makePara('Jabatan / Tugas', { bold: true })] },
      { type: 'tableHeader', content: [makePara('Mata Pelajaran', { bold: true })] },
      { type: 'tableHeader', content: [makePara('Kelas Ampuan', { bold: true })] },
      { type: 'tableHeader', content: [makePara('Beban JP', { bold: true, align: 'right' })] },
    ],
  };

  const dataRows: TipTapJSONNode[] = rows.map((row, idx) => ({
    type: 'tableRow',
    content: [
      { type: 'tableCell', content: [makePara(String(idx + 1), { align: 'center' })] },
      { type: 'tableCell', content: [makePara(row.name)] },
      { type: 'tableCell', content: [makePara(row.role)] },
      { type: 'tableCell', content: [makePara(row.subjects)] },
      { type: 'tableCell', content: [makePara(row.classes)] },
      { type: 'tableCell', content: [makePara(`${row.jp}`, { align: 'right' })] },
    ],
  }));

  const totalRow: TipTapJSONNode = {
    type: 'tableRow',
    content: [
      { type: 'tableCell', content: [makePara('', { bold: true })] },
      { type: 'tableCell', content: [makePara(`Total (${rows.length} guru)`, { bold: true })] },
      { type: 'tableCell', content: [makePara('', { bold: true })] },
      { type: 'tableCell', content: [makePara('', { bold: true })] },
      { type: 'tableCell', content: [makePara('', { bold: true })] },
      { type: 'tableCell', content: [makePara(`${totalJP} JP`, { bold: true, align: 'right' })] },
    ],
  };

  return {
    sourceLabel,
    teacherCount: rows.length,
    totalJP,
    nodes: [
      makePara(
        `Daftar Pembagian Tugas & Beban Mengajar Guru (${sourceLabel}, TA ${state.settings.academicYear} Semester ${state.settings.semester}):`,
        { bold: true },
      ),
      {
        type: 'table',
        attrs: { tableLayout: 'grid', repeatHeader: true },
        content: [headerRow, ...dataRows, totalRow],
      },
    ],
  };
}

/**
 * Builds an aligned borderless Hari / Tanggal / Pukul / Tempat detail block for official invitations & memos.
 */
export function buildEventScheduleBlockNodes(params?: {
  dateText?: string;
  location?: string;
}): TipTapJSONNode[] {
  const dateLabel = params?.dateText || 'Senin, ................................';
  const locationLabel = params?.location || 'Aula / Ruang Rapat Madrasah';
  return [
    {
      type: 'table',
      attrs: { tableLayout: 'meta', repeatHeader: false },
      content: [
        {
          type: 'tableRow',
          content: [
            { type: 'tableCell', content: [makePara('Hari / Tanggal')] },
            { type: 'tableCell', content: [makePara(':')] },
            { type: 'tableCell', content: [makePara(dateLabel)] },
          ],
        },
        {
          type: 'tableRow',
          content: [
            { type: 'tableCell', content: [makePara('Waktu')] },
            { type: 'tableCell', content: [makePara(':')] },
            { type: 'tableCell', content: [makePara('08.00 WIB s.d. selesai')] },
          ],
        },
        {
          type: 'tableRow',
          content: [
            { type: 'tableCell', content: [makePara('Tempat')] },
            { type: 'tableCell', content: [makePara(':')] },
            { type: 'tableCell', content: [makePara(locationLabel)] },
          ],
        },
        {
          type: 'tableRow',
          content: [
            { type: 'tableCell', content: [makePara('Acara / Agenda')] },
            { type: 'tableCell', content: [makePara(':')] },
            { type: 'tableCell', content: [makePara('Rapat Koordinasi Akademik & Pembagian Tugas')] },
          ],
        },
      ],
    },
  ];
}

/**
 * Builds formal Indonesian SK Konsiderans (Menimbang / Mengingat / Memutuskan) using schema-safe borderless meta layout.
 */
export function buildKonsideransSkNodes(params: {
  schoolName: string;
  academicYear: string;
  semester: string;
}): TipTapJSONNode[] {
  return [
    {
      type: 'table',
      attrs: { tableLayout: 'meta', repeatHeader: false },
      content: [
        {
          type: 'tableRow',
          content: [
            { type: 'tableCell', content: [makePara('Menimbang', { bold: true })] },
            { type: 'tableCell', content: [makePara(':')] },
            {
              type: 'tableCell',
              content: [
                makePara(
                  `a. bahwa untuk kelancaran pelaksanaan kegiatan belajar mengajar di ${params.schoolName} Tahun Ajaran ${params.academicYear} Semester ${params.semester}, dipandang perlu menetapkan surat keputusan ini;`,
                  { align: 'justify' },
                ),
                makePara(
                  'b. bahwa nama-nama yang tercantum dalam lampiran keputusan ini dipandang cakap dan memenuhi syarat untuk melaksanakan tugas dimaksud.',
                  { align: 'justify' },
                ),
              ],
            },
          ],
        },
        {
          type: 'tableRow',
          content: [
            { type: 'tableCell', content: [makePara('Mengingat', { bold: true })] },
            { type: 'tableCell', content: [makePara(':')] },
            {
              type: 'tableCell',
              content: [
                makePara(
                  '1. Undang-Undang Nomor 20 Tahun 2003 tentang Sistem Pendidikan Nasional;',
                  { align: 'justify' },
                ),
                makePara(
                  '2. Peraturan Menteri Agama Republik Indonesia tentang Penyelenggaraan Pendidikan Madrasah;',
                  { align: 'justify' },
                ),
                makePara(
                  `3. Program Kerja Tahunan ${params.schoolName} Tahun Ajaran ${params.academicYear}.`,
                  { align: 'justify' },
                ),
              ],
            },
          ],
        },
      ],
    },
    {
      type: 'heading',
      attrs: { level: 3, textAlign: 'center' },
      content: [{ type: 'text', text: 'MEMUTUSKAN:' }],
    },
    {
      type: 'table',
      attrs: { tableLayout: 'meta', repeatHeader: false },
      content: [
        {
          type: 'tableRow',
          content: [
            { type: 'tableCell', content: [makePara('Menetapkan', { bold: true })] },
            { type: 'tableCell', content: [makePara(':')] },
            {
              type: 'tableCell',
              content: [
                makePara(
                  `KEPUTUSAN KEPALA ${params.schoolName.toUpperCase()} TENTANG PENETAPAN TUGAS TAHUN AJARAN ${params.academicYear}.`,
                  { bold: true },
                ),
              ],
            },
          ],
        },
        {
          type: 'tableRow',
          content: [
            { type: 'tableCell', content: [makePara('KESATU', { bold: true })] },
            { type: 'tableCell', content: [makePara(':')] },
            {
              type: 'tableCell',
              content: [
                makePara(
                  'Menetapkan pembagian tugas dan tanggung jawab sebagaimana tercantum dalam lampiran keputusan ini.',
                  { align: 'justify' },
                ),
              ],
            },
          ],
        },
        {
          type: 'tableRow',
          content: [
            { type: 'tableCell', content: [makePara('KEDUA', { bold: true })] },
            { type: 'tableCell', content: [makePara(':')] },
            {
              type: 'tableCell',
              content: [
                makePara(
                  'Keputusan ini berlaku sejak tanggal ditetapkan dan apabila terdapat kekeliruan akan diperbaiki sebagaimana mestinya.',
                  { align: 'justify' },
                ),
              ],
            },
          ],
        },
      ],
    },
  ];
}

export function buildTembusanYthNodes(): TipTapJSONNode[] {
  return [
    makePara('Tembusan Yth.:', { bold: true }),
    {
      type: 'orderedList',
      attrs: { start: 1 },
      content: [
        { type: 'listItem', content: [makePara('Ketua Yayasan / Pimpinan Lembaga')] },
        { type: 'listItem', content: [makePara('Pengawas Madrasah Kantor Kementerian Agama setempat')] },
        { type: 'listItem', content: [makePara('Yang bersangkutan untuk dilaksanakan')] },
        { type: 'listItem', content: [makePara('Arsip')] },
      ],
    },
  ];
}

// ============================================================================
// 5. TABLE AUTO-TOTAL ROW (SUM NUMERIC COLUMNS & COUNT DATA ROWS)
// ============================================================================

export function parseIndonesianNumericCell(raw: string): { value: number; hasJpSuffix: boolean } | null {
  const clean = raw.trim();
  if (!clean) return null;
  const hasJpSuffix = /\bjp\b$/i.test(clean);
  const stripped = clean
    .replace(/\bjp\b/gi, '')
    .replace(/rp\.?/gi, '')
    .trim();
  // Reject non-numeric prose (e.g. dates "12-11-2026" or NIP strings >= 10 digits)
  if (/^\d{10,}$/.test(stripped) || /\d+[-/]\d+/.test(stripped)) {
    return null;
  }
  if (!/^-?[\d.,]+$/.test(stripped)) return null;

  // Indonesian thousands dot separator heuristic (e.g. "1.500.000") vs decimal
  let normalized = stripped;
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(stripped)) {
    normalized = stripped.replace(/\./g, '').replace(',', '.');
  } else if (stripped.includes(',') && !stripped.includes('.')) {
    normalized = stripped.replace(',', '.');
  }

  const num = Number(normalized);
  if (!Number.isFinite(num)) return null;
  return { value: num, hasJpSuffix };
}

export function computeTableAutoTotalRow(rows: string[][]): {
  rowCells: string[];
  dataRowCount: number;
  summedColumns: number[];
} | null {
  if (rows.length < 2) return null;
  const headerCells = rows[0] ?? [];
  const colCount = Math.max(...rows.map((r) => r.length));
  if (colCount < 2) return null;

  // Exclude header row (index 0) and any existing bottom Total/Jumlah row
  const lastRow = rows[rows.length - 1] ?? [];
  const hasExistingTotalRow = lastRow.some((c) => /^(jumlah|total)\b/i.test(c.trim()));
  const dataRows = rows.slice(1, hasExistingTotalRow ? rows.length - 1 : rows.length);
  if (dataRows.length === 0) return null;

  const rowCells = new Array<string>(colCount).fill('');
  const summedColumns: number[] = [];

  for (let col = 0; col < colCount; col += 1) {
    const hdr = (headerCells[col] ?? '').trim().toLowerCase();
    // Skip serial number column
    if (col === 0 && (hdr === 'no' || hdr === 'no.' || hdr === '#')) {
      continue;
    }

    let numericHits = 0;
    let jpHits = 0;
    let sum = 0;
    let nonEmptyHits = 0;

    for (const r of dataRows) {
      const cellText = (r[col] ?? '').trim();
      if (!cellText) continue;
      nonEmptyHits += 1;
      const parsed = parseIndonesianNumericCell(cellText);
      if (parsed !== null) {
        numericHits += 1;
        sum += parsed.value;
        if (parsed.hasJpSuffix) jpHits += 1;
      }
    }

    if (nonEmptyHits > 0 && numericHits === nonEmptyHits) {
      const rounded = Math.round(sum * 100) / 100;
      const formatted = Number.isInteger(rounded)
        ? String(rounded)
        : rounded.toLocaleString('id-ID', { maximumFractionDigits: 2 });
      const jpCol = jpHits > 0 || hdr.includes('jp');
      rowCells[col] = jpCol ? `${formatted} JP` : formatted;
      summedColumns.push(col);
    }
  }

  // Place label with COUNT in first non-serial label column
  const labelCol =
    (headerCells[0] ?? '').trim().toLowerCase().startsWith('no') && colCount > 1 ? 1 : 0;
  rowCells[labelCol] = `Jumlah (${dataRows.length} data)`;

  return {
    rowCells,
    dataRowCount: dataRows.length,
    summedColumns,
  };
}

/**
 * Computes and inserts or updates a bold bottom Jumlah/Total row on the active TipTap table.
 */
export function upsertTableAutoTotalRow(editor: Editor | null): {
  ok: boolean;
  dataRowCount: number;
  summedColumns: number[];
  message: string;
} {
  if (!editor || !editor.isActive('table')) {
    return {
      ok: false,
      dataRowCount: 0,
      summedColumns: [],
      message: 'Letakkan kursor di dalam tabel terlebih dahulu.',
    };
  }

  const { $from } = editor.state.selection;
  let tableDepth = -1;
  for (let d = $from.depth; d > 0; d -= 1) {
    if ($from.node(d).type.name === 'table') {
      tableDepth = d;
      break;
    }
  }
  if (tableDepth < 0) {
    return {
      ok: false,
      dataRowCount: 0,
      summedColumns: [],
      message: 'Tabel aktif tidak ditemukan.',
    };
  }

  const tableNode = $from.node(tableDepth);
  const tablePos = $from.before(tableDepth);

  const matrix: string[][] = [];
  tableNode.forEach((rowNode) => {
    const rowCells: string[] = [];
    rowNode.forEach((cellNode) => {
      rowCells.push(cellNode.textContent.trim());
    });
    matrix.push(rowCells);
  });

  const computed = computeTableAutoTotalRow(matrix);
  if (!computed) {
    return {
      ok: false,
      dataRowCount: 0,
      summedColumns: [],
      message: 'Tabel memerlukan minimal 1 baris header dan 1 baris data untuk dihitung.',
    };
  }

  const lastRow = matrix[matrix.length - 1] ?? [];
  const hasExistingTotalRow = lastRow.some((c) => /^(jumlah|total)\b/i.test(c.trim()));

  const schema = editor.state.schema;
  const totalPmCells = computed.rowCells.map((val, idx) => {
    const isNumericCol = computed.summedColumns.includes(idx);
    const pAttrs = isNumericCol ? { textAlign: 'right' } : {};
    const boldMark = schema.marks.bold ? [schema.marks.bold.create()] : [];
    const paragraphNode = schema.nodes.paragraph.create(
      pAttrs,
      val ? schema.text(val, boldMark) : undefined,
    );
    return schema.nodes.tableCell.create(null, paragraphNode);
  });
  const totalRowNode = schema.nodes.tableRow.create(null, totalPmCells);

  const newRows: typeof totalRowNode[] = [];
  const rowLimit = hasExistingTotalRow ? tableNode.childCount - 1 : tableNode.childCount;
  for (let i = 0; i < rowLimit; i += 1) {
    newRows.push(tableNode.child(i));
  }
  newRows.push(totalRowNode);

  const updatedTable = schema.nodes.table.create(tableNode.attrs, newRows);
  const tr = editor.state.tr.replaceWith(tablePos, tablePos + tableNode.nodeSize, updatedTable);
  editor.view.dispatch(tr);

  return {
    ok: true,
    dataRowCount: computed.dataRowCount,
    summedColumns: computed.summedColumns,
    message:
      computed.summedColumns.length > 0
        ? `Baris Jumlah diperbarui (${computed.dataRowCount} baris, ${computed.summedColumns.length} kolom angka dijumlahkan).`
        : `Baris Jumlah (${computed.dataRowCount} data) ditambahkan di bagian bawah tabel.`,
  };
}

// ============================================================================
// 6. LOCAL REVISION CHECKPOINTS (Scoped to draftId in localStorage)
// ============================================================================

export interface StudioRevisionCheckpoint {
  id: string;
  draftId: string;
  label: string;
  createdAt: string;
  wordCount: number;
  content: TipTapJSONContent;
}

const CHECKPOINT_STORAGE_PREFIX = 'signal.persuratan.checkpoints.v1.';
const MAX_CHECKPOINTS_PER_DRAFT = 15;

export function listRevisionCheckpoints(draftId: string): StudioRevisionCheckpoint[] {
  if (!draftId || typeof window === 'undefined' || !window.localStorage) {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(`${CHECKPOINT_STORAGE_PREFIX}${draftId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StudioRevisionCheckpoint[]) : [];
  } catch {
    return [];
  }
}

export function saveRevisionCheckpoint(params: {
  draftId: string;
  label?: string;
  content: TipTapJSONContent;
  wordCount: number;
}): StudioRevisionCheckpoint[] {
  const { draftId, label, content, wordCount } = params;
  const canonical = normalizeStudioContentForPersistence(content);
  const entry: StudioRevisionCheckpoint = {
    id: `chk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    draftId,
    label: label?.trim() || `Checkpoint ${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`,
    createdAt: new Date().toISOString(),
    wordCount,
    content: canonical,
  };
  const next = [entry, ...listRevisionCheckpoints(draftId)].slice(0, MAX_CHECKPOINTS_PER_DRAFT);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(`${CHECKPOINT_STORAGE_PREFIX}${draftId}`, JSON.stringify(next));
    } catch {
      // Ignore quota errors gracefully
    }
  }
  return next;
}

export function deleteRevisionCheckpoint(draftId: string, checkpointId: string): StudioRevisionCheckpoint[] {
  const next = listRevisionCheckpoints(draftId).filter((c) => c.id !== checkpointId);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(`${CHECKPOINT_STORAGE_PREFIX}${draftId}`, JSON.stringify(next));
    } catch {
      // Ignore storage error
    }
  }
  return next;
}

// ============================================================================
// 7. OFFICIAL .DOCX ROUND-TRIP (Import via mammoth & Export via docx)
// ============================================================================

export async function importDocxArrayBufferToCleanHtml(arrayBuffer: ArrayBuffer): Promise<{
  html: string;
  warnings: string[];
}> {
  const result = await mammoth.convertToHtml({ arrayBuffer });
  const cleaned = cleanPastedOfficialHtml(result.value ?? '');
  return {
    html: cleaned || '<p></p>',
    warnings: (result.messages ?? []).map((m) => m.message).filter(Boolean),
  };
}

function mapDocxAlignment(align?: unknown): (typeof AlignmentType)[keyof typeof AlignmentType] | undefined {
  if (align === 'center') return AlignmentType.CENTER;
  if (align === 'right') return AlignmentType.RIGHT;
  if (align === 'justify') return AlignmentType.JUSTIFIED;
  if (align === 'left') return AlignmentType.LEFT;
  return undefined;
}

function buildDocxRuns(nodes: TipTapJSONNode[] | undefined, state?: AppState, recipient?: Teacher | null): TextRun[] {
  if (!nodes || nodes.length === 0) return [new TextRun({ text: '' })];
  const runs: TextRun[] = [];
  for (const node of nodes) {
    if (node.type === 'hardBreak') {
      runs.push(new TextRun({ break: 1 }));
      continue;
    }
    if (node.type === 'mention') {
      const key = normalizeTokenKey(String(node.attrs?.id ?? ''));
      const rawToken = `{{${key}}}`;
      const text = state ? resolveSmartVariablesInText(rawToken, state, recipient) : rawToken;
      runs.push(
        new TextRun({
          text,
          font: 'Times New Roman',
          size: 23,
        }),
      );
      continue;
    }
    if (node.type !== 'text') continue;
    const rawText = node.text ?? '';
    const text = state ? resolveSmartVariablesInText(rawText, state, recipient) : rawText;
    const marks = new Set((node.marks ?? []).map((m) => m.type));
    runs.push(
      new TextRun({
        text,
        bold: marks.has('bold'),
        italics: marks.has('italic'),
        underline: marks.has('underline') ? {} : undefined,
        font: 'Times New Roman',
        size: 23, // 11.5pt
      }),
    );
  }
  return runs.length > 0 ? runs : [new TextRun({ text: '' })];
}

export async function exportOfficialLetterToDocxBytes(params: {
  state: AppState;
  title: string;
  documentNumber?: string;
  documentDate?: string;
  includeKopSurat?: boolean;
  content: TipTapJSONContent;
  pageSettings: DocumentStudioPageSettings;
  recipientTeacher?: Teacher | null;
}): Promise<Uint8Array> {
  const {
    state,
    title,
    documentNumber,
    includeKopSurat = true,
    content,
    pageSettings,
    recipientTeacher,
  } = params;

  const resolvedContent = resolveSmartVariablesInContent(content, state, recipientTeacher);
  const children: Array<Paragraph | Table> = [];

  if (includeKopSurat) {
    const schoolName = (state.settings.schoolName || 'MADRASAH TSANAWIYAH').toUpperCase();
    const ministry = state.settings.ministry || 'KEMENTERIAN AGAMA REPUBLIK INDONESIA';
    const addressParts = [
      state.settings.address,
      state.settings.city,
      state.settings.postalCode,
    ]
      .filter(Boolean)
      .join(', ');
    const contactParts = [
      state.settings.phone ? `Telp. ${state.settings.phone}` : '',
      state.settings.email ? `Email: ${state.settings.email}` : '',
    ]
      .filter(Boolean)
      .join(' · ');

    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 40 },
        children: [
          new TextRun({ text: ministry.toUpperCase(), bold: true, size: 22, font: 'Times New Roman' }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 40 },
        children: [
          new TextRun({ text: schoolName, bold: true, size: 28, font: 'Times New Roman' }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 140 },
        border: {
          bottom: { style: BorderStyle.DOUBLE, size: 12, color: '000000' },
        },
        children: [
          new TextRun({
            text: [addressParts, contactParts].filter(Boolean).join(' | '),
            size: 19,
            font: 'Times New Roman',
          }),
        ],
      }),
    );
  }

  if (documentNumber?.trim()) {
    children.push(
      new Paragraph({
        spacing: { before: 80, after: 120 },
        children: [
          new TextRun({
            text: `${title} — Nomor: ${documentNumber.trim()}`,
            bold: true,
            size: 21,
            font: 'Times New Roman',
          }),
        ],
      }),
    );
  }

  for (const node of resolvedContent.content ?? []) {
    if (node.type === 'pageBreak') {
      children.push(new Paragraph({ pageBreakBefore: true, children: [new TextRun('')] }));
      continue;
    }
    if (node.type === 'horizontalRule') {
      children.push(
        new Paragraph({
          spacing: { before: 80, after: 80 },
          border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: '000000' } },
          children: [new TextRun('')],
        }),
      );
      continue;
    }
    if (node.type === 'heading') {
      const lvl = node.attrs?.level;
      children.push(
        new Paragraph({
          heading:
            lvl === 1
              ? HeadingLevel.HEADING_1
              : lvl === 3
                ? HeadingLevel.HEADING_3
                : HeadingLevel.HEADING_2,
          alignment: mapDocxAlignment(node.attrs?.textAlign),
          spacing: { before: 120, after: 80 },
          children: buildDocxRuns(node.content, state, recipientTeacher),
        }),
      );
      continue;
    }
    if (node.type === 'bulletList' || node.type === 'orderedList') {
      const items = node.content ?? [];
      items.forEach((li, idx) => {
        const firstPara = li.content?.[0];
        const prefix = node.type === 'orderedList' ? `${idx + 1}. ` : '• ';
        children.push(
          new Paragraph({
            indent: { left: 420 },
            spacing: { after: 60 },
            children: [
              new TextRun({ text: prefix, font: 'Times New Roman', size: 23 }),
              ...buildDocxRuns(firstPara?.content, state, recipientTeacher),
            ],
          }),
        );
      });
      continue;
    }
    if (node.type === 'table') {
      const layout = typeof node.attrs?.tableLayout === 'string' ? node.attrs.tableLayout : 'grid';
      const isBorderless =
        layout === 'borderless' ||
        layout === 'meta' ||
        layout === 'letter_header' ||
        layout === 'signature';

      const noBorders = {
        top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      };

      const gridBorders = {
        top: { style: BorderStyle.SINGLE, size: 4, color: '222222' },
        bottom: { style: BorderStyle.SINGLE, size: 4, color: '222222' },
        left: { style: BorderStyle.SINGLE, size: 4, color: '222222' },
        right: { style: BorderStyle.SINGLE, size: 4, color: '222222' },
      };

      const docxRows = (node.content ?? []).map((rowNode) => {
        const docxCells = (rowNode.content ?? []).map((cellNode) => {
          const isHeader = cellNode.type === 'tableHeader';
          const paras = (cellNode.content ?? [{ type: 'paragraph' }]).map(
            (p) =>
              new Paragraph({
                alignment: mapDocxAlignment(p.attrs?.textAlign),
                spacing: { after: 40 },
                children: buildDocxRuns(p.content, state, recipientTeacher),
              }),
          );
          return new TableCell({
            borders: isBorderless ? noBorders : gridBorders,
            verticalAlign:
              cellNode.attrs?.verticalAlign === 'middle'
                ? VerticalAlign.CENTER
                : cellNode.attrs?.verticalAlign === 'bottom'
                  ? VerticalAlign.BOTTOM
                  : VerticalAlign.TOP,
            shading:
              !isBorderless && isHeader
                ? { fill: 'F2F2F2', type: ShadingType.CLEAR, color: 'auto' }
                : undefined,
            margins: isBorderless
              ? { top: 30, bottom: 30, left: 40, right: 40 }
              : { top: 70, bottom: 70, left: 100, right: 100 },
            children: paras,
          });
        });
        return new TableRow({
          tableHeader: rowNode.content?.every((c) => c.type === 'tableHeader') ?? false,
          children: docxCells,
        });
      });

      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: docxRows,
        }),
      );
      children.push(new Paragraph({ spacing: { after: 60 }, children: [new TextRun('')] }));
      continue;
    }

    children.push(
      new Paragraph({
        alignment: mapDocxAlignment(node.attrs?.textAlign),
        spacing: { after: 100 },
        children: buildDocxRuns(node.content, state, recipientTeacher),
      }),
    );
  }

  const mmToTwip = (mm: number) => Math.round(mm * 56.6929);
  const isF4 = pageSettings.paperSize === 'f4';
  const pageWidthMm =
    pageSettings.orientation === 'landscape' ? (isF4 ? 330 : 297) : isF4 ? 215 : 210;
  const pageHeightMm =
    pageSettings.orientation === 'landscape' ? (isF4 ? 215 : 210) : isF4 ? 330 : 297;

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              width: mmToTwip(pageWidthMm),
              height: mmToTwip(pageHeightMm),
            },
            margin: {
              top: mmToTwip(pageSettings.marginsMm.top),
              right: mmToTwip(pageSettings.marginsMm.right),
              bottom: mmToTwip(pageSettings.marginsMm.bottom),
              left: mmToTwip(pageSettings.marginsMm.left),
            },
          },
        },
        children,
      },
    ],
  });

  const arrayBuffer = await Packer.toArrayBuffer(doc);
  return new Uint8Array(arrayBuffer);
}

// ============================================================================
// 8. VERIFICATION QR SEAL (qrcode SVG) & LETTER NUMBER ROMAN ASSISTANT
// ============================================================================

export interface VerificationQrPayload {
  nomorSurat: string;
  tanggal: string;
  perihal: string;
  nipPenandatangan: string;
  namaPenandatangan: string;
  madrasah: string;
}

export async function generateVerificationQrSvg(payload: VerificationQrPayload): Promise<string> {
  const qrText = [
    `VERIFIKASI DOKUMEN RESMI`,
    `Madrasah: ${payload.madrasah}`,
    `Nomor: ${payload.nomorSurat}`,
    `Tanggal: ${formatIndonesianDate(payload.tanggal)}`,
    `Perihal: ${payload.perihal}`,
    `Penandatangan: ${payload.namaPenandatangan}`,
    `NIP: ${payload.nipPenandatangan || '-'}`,
  ].join('\n');

  return QRCode.toString(qrText, {
    type: 'svg',
    margin: 1,
    width: 96,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0b2923',
      light: '#ffffff',
    },
  });
}

export interface ClassificationCodeOption {
  code: string;
  label: string;
  kindHint?: DocumentKind;
}

export const MADRASAH_CLASSIFICATION_CODES: readonly ClassificationCodeOption[] = [
  { code: 'Und', label: 'Und — Surat Undangan Resmi', kindHint: 'UNDANGAN' },
  { code: 'SK', label: 'SK — Surat Keputusan Kepala Madrasah', kindHint: 'SK' },
  { code: 'ST', label: 'ST — Surat Tugas Guru/Pegawai', kindHint: 'SURAT_TUGAS' },
  { code: 'Ket', label: 'Ket — Surat Keterangan', kindHint: 'SURAT_KETERANGAN' },
  { code: 'BA', label: 'BA — Berita Acara Resmi', kindHint: 'BERITA_ACARA' },
  { code: 'Not', label: 'Not — Notula Rapat', kindHint: 'NOTULA' },
  { code: 'Lap', label: 'Lap — Laporan Kegiatan', kindHint: 'LAPORAN' },
  { code: 'S.Kel', label: 'S.Kel — Surat Keluar Umum', kindHint: 'SURAT_KELUAR' },
  { code: 'PP.00', label: 'PP.00 — Kurikulum & Pengajaran (Kemenag)', kindHint: 'SURAT_KELUAR' },
  { code: 'KP.01', label: 'KP.01 — Kepegawaian & Pembagian Tugas', kindHint: 'SK' },
  { code: 'KU.00', label: 'KU.00 — Keuangan / Rencana Anggaran', kindHint: 'SURAT_KELUAR' },
  { code: 'HM.01', label: 'HM.01 — Kehumasan & Komite Madrasah', kindHint: 'UNDANGAN' },
];

export function buildLetterNumberAssistantPreview(params: {
  state: AppState;
  kind: DocumentKind;
  documentDate: string;
  classificationCode?: string;
  excludeDocumentId?: string | null;
}): {
  suggestedNumber: string;
  nextSequence: number;
  romanMonth: string;
  year: string;
  classificationCode: string;
} {
  const { state, kind, documentDate, classificationCode, excludeDocumentId } = params;
  const code = classificationCode?.trim() || DEFAULT_KIND_CODES[kind] || 'S.Kel';
  const result = computeNextSequentialNumber({
    state,
    kind,
    documentDate,
    excludeDocumentId,
    configOverride: {
      ...(state.settings.documentNumbering ?? {}),
      kindCodes: {
        ...(state.settings.documentNumbering?.kindCodes ?? {}),
        [kind]: code,
      },
    },
  });

  const dateMatch = /^(\d{4})-(\d{2})-\d{2}$/.exec((documentDate ?? '').trim());
  const year = dateMatch?.[1] ?? String(new Date().getFullYear());
  const monthNum = dateMatch ? Number(dateMatch[2]) : new Date().getMonth() + 1;

  return {
    suggestedNumber: result.suggestedNumber,
    nextSequence: result.nextSequence,
    romanMonth: formatRomanMonth(monthNum),
    year,
    classificationCode: code,
  };
}
